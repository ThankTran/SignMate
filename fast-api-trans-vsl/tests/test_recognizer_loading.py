from __future__ import annotations

import pytest

from app.recognizer import RecognizerUnavailable, VideoMAEVSLRecognizer


@pytest.fixture
def tiny_checkpoint(tmp_path):
    torch = pytest.importorskip("torch")
    transformers = pytest.importorskip("transformers")
    from torch import nn

    config = transformers.VideoMAEConfig(
        image_size=32,
        patch_size=16,
        num_frames=4,
        tubelet_size=2,
        hidden_size=32,
        num_hidden_layers=1,
        num_attention_heads=4,
        intermediate_size=64,
        num_labels=2,
    )
    config.save_pretrained(tmp_path)
    transformers.VideoMAEImageProcessor(size={"shortest_edge": 32}).save_pretrained(tmp_path)
    original = transformers.VideoMAEForVideoClassification(config)
    in_features = original.classifier.in_features
    original.classifier = nn.Sequential(
        nn.LayerNorm(in_features), nn.Dropout(0.3), nn.Linear(in_features, 2)
    )
    expected = original.state_dict()
    torch.save(expected, tmp_path / "classifier_sequential.pth")
    return tmp_path, expected


def test_load_uses_complete_checkpoint_without_base_weights(tiny_checkpoint, monkeypatch):
    torch = pytest.importorskip("torch")
    model_path, expected = tiny_checkpoint
    assert not (model_path / "model.safetensors").exists()
    monkeypatch.setenv("VSL_MODEL_PATH", str(model_path))
    recognizer = VideoMAEVSLRecognizer()
    monkeypatch.setattr(recognizer, "_select_device", lambda _torch: "cpu")

    recognizer.load()

    assert recognizer.status["loaded"] is True
    assert recognizer.status["device"] == "cpu"
    assert all(
        torch.equal(actual, expected[name])
        for name, actual in recognizer._model.state_dict().items()
    )


def test_incomplete_checkpoint_is_rejected(tiny_checkpoint, monkeypatch):
    torch = pytest.importorskip("torch")
    model_path, expected = tiny_checkpoint
    torch.save(
        {name: tensor for name, tensor in expected.items() if name != "classifier.2.bias"},
        model_path / "classifier_sequential.pth",
    )
    monkeypatch.setenv("VSL_MODEL_PATH", str(model_path))
    recognizer = VideoMAEVSLRecognizer()

    with pytest.raises(RecognizerUnavailable, match="Missing key"):
        recognizer.load()

    assert recognizer.status["loaded"] is False
