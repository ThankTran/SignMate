from fastapi.testclient import TestClient

from app.main import app
from app.ollama_normalizer import OllamaCloudError, ollama_normalizer
from app.recognizer import Prediction
from app.video_to_text import video_to_text_service


def test_clip_falls_back_to_frontend_and_supports_head(monkeypatch, tmp_path):
    import app.main as main

    dataset = tmp_path / "dataset"
    frontend = tmp_path / "frontend"
    dataset.mkdir()
    frontend.mkdir()
    (frontend / "W123.mp4").write_bytes(b"reference clip")
    monkeypatch.setattr(main, "FULL_DATA_DIR", dataset)
    monkeypatch.setattr(main, "FRONTEND_DATA_DIR", frontend)
    client = TestClient(app)
    assert client.get("/api/v1/videos/clips/W123.mp4").content == b"reference clip"
    response = client.head("/api/v1/videos/clips/W123.mp4")
    assert response.status_code == 200
    assert response.content == b""


def test_single_label_does_not_call_cloud(monkeypatch):
    def unexpected(*args, **kwargs):
        raise AssertionError("Single label must not call cloud")

    monkeypatch.setattr("app.ollama_normalizer.httpx.post", unexpected)
    assert ollama_normalizer.labels_to_text(["Xin lỗi"]) == "Xin lỗi"


def test_video_uses_hand_focus_and_calls_language_model_once(monkeypatch, tmp_path):
    import app.video_to_text as video

    monkeypatch.setattr(video, "video_duration", lambda path: 4.0)
    monkeypatch.setattr(video.hand_activity_detector, "analyze_hands", lambda path: {
        "has_hands": True, "overall_start": 1.0,
        "overall_end": 3.0, "hand_center_x": 0.7,
    })
    intervals = []

    def predict(path, start, end, top_k, focus_x):
        intervals.append((start, end, focus_x))
        return [Prediction(label="Xin lỗi", confidence=0.95)]

    monkeypatch.setattr(video.recognizer, "predict_interval", predict)
    calls = []

    def offline(labels):
        calls.append(labels)
        raise OllamaCloudError("offline")

    monkeypatch.setattr(video.ollama_normalizer, "labels_to_text", offline)
    result = video_to_text_service.translate(tmp_path / "sample.mp4", expected_signs=1)
    assert intervals == [(1.0, 3.0, 0.7)]
    assert calls == [["Xin lỗi"]]
    assert result["text"] == "Xin lỗi"
    assert result["language_model"] == "raw-labels-fallback"
