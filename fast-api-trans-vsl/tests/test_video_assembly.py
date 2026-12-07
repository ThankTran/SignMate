from pathlib import Path

import pytest

from app import text_to_vsl_video as module


def test_video_is_only_published_after_assembly(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "GENERATED_DIR", tmp_path)

    def assemble(command, **kwargs):
        assert not (tmp_path / "cache.mp4").exists()
        Path(command[-1]).write_bytes(b"complete-video")

    monkeypatch.setattr(module.subprocess, "run", assemble)
    output = module.assemble_videos([{"path": Path("input.mp4")}], "cache")
    assert output.read_bytes() == b"complete-video"
    assert list(tmp_path.iterdir()) == [output]


def test_failed_assembly_does_not_leave_a_playable_cache_entry(tmp_path, monkeypatch):
    monkeypatch.setattr(module, "GENERATED_DIR", tmp_path)

    def fail(command, **kwargs):
        Path(command[-1]).write_bytes(b"partial")
        raise module.subprocess.CalledProcessError(1, command, stderr=b"decode failed")

    monkeypatch.setattr(module.subprocess, "run", fail)
    with pytest.raises(module.VideoAssemblyError):
        module.assemble_videos([{"path": Path("input.mp4")}], "cache")
    assert list(tmp_path.iterdir()) == []
