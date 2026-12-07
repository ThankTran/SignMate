from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.text_to_vsl_video import DatasetUnavailable, TextToVSLVideoService


client = TestClient(app)


def test_exact_request_preserves_accent_and_never_calls_llm(monkeypatch):
    def unexpected(*args, **kwargs):
        raise AssertionError("Learning requests must not use the LLM")

    monkeypatch.setattr("app.text_to_vsl_video.ollama_normalizer.normalize", unexpected)
    monkeypatch.setattr("app.text_to_vsl_video.KaggleVSLDictionary._materialize", lambda self, filename: Path(filename))
    monkeypatch.setattr("app.text_to_vsl_video.assemble_videos", lambda clips, key: Path("test.mp4"))
    for text, expected in [("A", "a"), ("Ă", "ă"), ("Â", "â"), ("Đ", "đ"), ("0", "0 (số không)")]:
        response = client.post("/api/v1/translate/text-to-vsl-video", json={"text": text, "exact": True})
        assert response.status_code == 200
        assert response.json()["labels"] == [expected]
        assert response.json()["model"] == "dataset-exact"


def test_missing_exact_sign_is_404_not_fuzzy_match():
    response = client.post("/api/v1/translate/text-to-vsl-video", json={"text": "signmate unknown learning sign", "exact": True})
    assert response.status_code == 404


def test_missing_dataset_is_503(monkeypatch):
    def missing(*args):
        raise DatasetUnavailable("Missing video")

    monkeypatch.setattr("app.main.text_to_vsl_video_service.translate_exact", missing)
    response = client.post("/api/v1/translate/text-to-vsl-video", json={"text": "A", "exact": True})
    assert response.status_code == 503


def test_exact_api_rejects_blank():
    assert client.post("/api/v1/translate/text-to-vsl-video", json={"text": " ", "exact": True}).status_code == 422


def test_exact_dictionary_missing_file_is_reported(monkeypatch):
    service = TextToVSLVideoService()

    def missing():
        raise FileNotFoundError()

    monkeypatch.setattr(service.dictionary, "_load", missing)
    with pytest.raises(DatasetUnavailable):
        service.translate_exact("A")
