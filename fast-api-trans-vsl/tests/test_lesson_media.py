"""Deployment checks run without inference dependencies or network access."""
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch


SPEC = importlib.util.spec_from_file_location(
    "lesson_media_downloader",
    Path(__file__).resolve().parents[1] / "scripts" / "download_kaggle_dataset.py",
)
media = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(media)


class LessonMediaTests(unittest.TestCase):
    def test_manifest_covers_r_and_deduplicates_shared_clips(self):
        names = media.lesson_filenames()
        self.assertIn("D0511.mp4", names)
        self.assertEqual(len(names), len(set(names)))
        self.assertGreater(len(names), 500)

    def test_manifest_rejects_paths_outside_video_directory(self):
        with tempfile.TemporaryDirectory() as folder:
            manifest = Path(folder) / "manifest.json"
            manifest.write_text(json.dumps({"topics": {"Letters": {"Basic": [
                {"filename": "../secret.mp4"},
            ]}}}), encoding="utf-8")
            with self.assertRaises(ValueError):
                media.lesson_filenames(manifest)

    def test_bundled_clip_is_available_and_html_is_not_a_video(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            dataset, bundled = root / "dataset", root / "bundled"
            dataset.mkdir()
            bundled.mkdir()
            (dataset / "bad.mp4").write_bytes(b"<html>Not found</html>")
            (bundled / "bad.mp4").write_bytes(b"\x00\x00\x00\x20ftypisom")
            (bundled / "good.mp4").write_bytes(b"\x00\x00\x00\x20ftypisom")
            with patch.object(media, "OUTPUT_DIR", dataset), patch.object(media, "FRONTEND_DIR", bundled):
                self.assertFalse(media.available("bad.mp4"))
                self.assertFalse(media.available("missing.mp4"))
                self.assertTrue(media.available("good.mp4"))
                with patch.object(media.subprocess, "run", side_effect=AssertionError("No download needed")):
                    self.assertEqual(media.download("good.mp4"), ("good.mp4", True, "cached"))

    def test_check_exits_unsuccessfully_without_downloading_when_media_is_missing(self):
        with patch.object(sys, "argv", ["downloader", "--lessons", "--check"]), \
             patch.object(media, "lesson_filenames", return_value=["D0511.mp4"]), \
             patch.object(media, "available", return_value=False), \
             patch.object(media, "download", side_effect=AssertionError("Check must be read-only")), \
             patch("builtins.print"):
            with self.assertRaisesRegex(SystemExit, "D0511.mp4"):
                media.main()


if __name__ == "__main__":
    unittest.main()
