from fastapi.testclient import TestClient

from app.main import app, RECOGNITION_LABELS_100


client = TestClient(app)


def test_cors_headers():
    response = client.options(
        "/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_vocabulary_summary():
    response = client.get("/api/v1/vocabulary/summary")
    assert response.status_code == 200
    data = response.json()
    assert data["dictionary_count"] >= 3000
    assert data["recognition_count"] == 100
    assert len(data["recognition_labels"]) == 100
    assert "Xin lỗi" in data["recognition_labels"]
    assert "Chào" in data["recognition_labels"]
    assert len(data["sample_words"]) > 0


def test_vocabulary_search():
    response = client.get("/api/v1/vocabulary/search?q=chào&limit=5")
    assert response.status_code == 200
    results = response.json()
    assert len(results) > 0
    assert any("chào" in r["label"].lower() for r in results)
    assert results[0]["video_url"].startswith("/api/v1/videos/clips/")


def test_vocabulary_word_lookup_found():
    response = client.get("/api/v1/vocabulary/word/chào")
    assert response.status_code == 200
    data = response.json()
    assert data["found"] is True
    assert data["label"] == "chào"
    assert data["filename"] == "W00489.mp4"
    assert data["video_url"] == "/api/v1/videos/clips/W00489.mp4"


def test_vocabulary_word_lookup_not_found():
    response = client.get("/api/v1/vocabulary/word/từ_không_có_trong_từ_điển_12345")
    assert response.status_code == 200
    data = response.json()
    assert data["found"] is False
    assert isinstance(data["suggestions"], list)


def test_segment_sentence_all_supported():
    response = client.post(
        "/api/v1/translate/segment-sentence",
        json={"text": "xin lỗi ban ngày"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["supported_count"] == 2
    assert data["unsupported_count"] == 0
    assert data["all_supported"] is True
    assert len(data["tokens"]) == 2
    assert data["tokens"][0]["label"] == "xin lỗi"
    assert data["tokens"][0]["supported"] is True
    assert data["tokens"][1]["label"] == "ban ngày"
    assert data["tokens"][1]["supported"] is True


def test_segment_uses_playable_sample_when_dictionary_clip_is_missing(monkeypatch, tmp_path):
    from app import main

    monkeypatch.setattr(main, "FULL_DATA_DIR", tmp_path)
    monkeypatch.setattr(main, "FRONTEND_DATA_DIR", tmp_path)
    lookup = client.get("/api/v1/vocabulary/word/ban ngày").json()
    assert lookup["video_url"] == "/api/v1/videos/recognition/Ban%20ng%C3%A0y"

    result = client.post("/api/v1/translate/segment-sentence", json={"text": "xin lỗi ban ngày"})
    assert result.status_code == 200
    tokens = result.json()["tokens"]
    assert [token["text"] for token in tokens] == ["xin lỗi", "ban ngày"]
    assert tokens[1]["video_url"] == lookup["video_url"]
    clip = client.get(tokens[1]["video_url"], headers={"Range": "bytes=0-63"})
    assert clip.status_code == 206
    assert clip.headers["content-type"] == "video/mp4"
    assert b"ftyp" in clip.content


def test_segment_sentence_with_unsupported_words():
    response = client.post(
        "/api/v1/translate/segment-sentence",
        json={"text": "xin lỗi laptop"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["supported_count"] == 1
    assert data["unsupported_count"] == 1
    assert data["all_supported"] is False
    tokens = data["tokens"]
    assert tokens[0]["supported"] is True
    assert tokens[0]["label"] == "xin lỗi"
    assert tokens[1]["supported"] is False
    assert tokens[1]["text"] == "laptop"
    assert len(tokens[1]["suggestions"]) > 0


def test_video_clip_endpoint_valid():
    response = client.get("/api/v1/videos/clips/W03990.mp4")
    assert response.status_code == 200
    assert response.headers["content-type"] == "video/mp4"


def test_video_clip_endpoint_invalid_filename():
    response = client.get("/api/v1/videos/clips/../../secret.mp4")
    assert response.status_code in (400, 404)


def test_video_clip_endpoint_missing_file():
    response = client.get("/api/v1/videos/clips/NONEXISTENT_CLIP_99999.mp4")
    assert response.status_code == 404


def test_recognition_labels_with_bundled_clips_can_be_segmented(monkeypatch, tmp_path):
    from app import main

    monkeypatch.setattr(main, "FULL_DATA_DIR", tmp_path)
    missing = []
    for label in RECOGNITION_LABELS_100:
        response = client.post("/api/v1/translate/segment-sentence", json={"text": label})
        assert response.status_code == 200
        data = response.json()
        if not data["all_supported"]:
            missing.append(label)
        assert len(data["tokens"]) == 1, label
    # These model labels have no exact sample in the bundled video library.
    assert set(missing) == {"Chán", "Nhận", "Nơi"}


def test_sentence_combines_dictionary_and_recognition_samples():
    data = client.post("/api/v1/translate/segment-sentence", json={"text": "Tôi thích ăn rau"}).json()
    assert data["all_supported"]
    assert [token["text"] for token in data["tokens"]] == ["tôi", "thích", "ăn", "rau"]
    assert "/videos/recognition/" in data["tokens"][0]["video_url"]
    assert "/videos/clips/" in data["tokens"][3]["video_url"]


def test_recognition_media_rejects_unknown_label():
    assert client.get("/api/v1/videos/recognition/unknown-label").status_code == 404


def test_recognition_media_is_playable_mp4():
    response = client.get("/api/v1/videos/recognition/Tôi")
    assert response.status_code == 200
    assert response.headers["content-type"] == "video/mp4"
    assert b"ftyp" in response.content[:32]
