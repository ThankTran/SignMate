from __future__ import annotations

import re
import os
import hashlib
import tempfile
from urllib.parse import quote
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator
from starlette.concurrency import run_in_threadpool

from app.ollama_normalizer import OllamaCloudError, normalized_key
from app.recognizer import RecognizerUnavailable, VideoDecodeError, clean_label, recognizer
from app.speech_recognizer import AudioDecodeError, SpeechRecognizerUnavailable, speech_recognizer
from app.text_to_vsl_video import (
    FRONTEND_DATA_DIR, FULL_DATA_DIR, DatasetUnavailable, UnknownLearningSign, VideoAssemblyError, VideoTooLarge, text_to_vsl_video_service, assemble_videos,
)
from app.video_to_text import NoSignsRecognized, video_to_text_service


BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"
VIDEO_SUFFIXES = {".mp4", ".mov", ".avi", ".mkv", ".webm"}
AUDIO_SUFFIXES = {".wav", ".mp3", ".m4a", ".aac", ".ogg", ".webm", ".mp4"}
CLIP_FILENAME_PATTERN = re.compile(r"^[a-zA-Z0-9_\-]+\.mp4$")


class VideoPrediction(BaseModel):
    label: str
    confidence: float


class VideoTextSegment(BaseModel):
    index: int
    start_seconds: float
    end_seconds: float
    label: str
    confidence: float
    accepted: bool
    top_predictions: list[VideoPrediction]


class VideoToTextResponse(BaseModel):
    filename: str
    text: str
    labels: list[str]
    segments: list[VideoTextSegment]
    duration_seconds: float
    segment_seconds: float
    recognition_model: str
    language_model: str


class TextToVSLVideoRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1_000)
    exact: bool = False

    @field_validator("text")
    @classmethod
    def text_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("text không được để trống")
        return value


class VSLVideoClip(BaseModel):
    label: str
    filename: str


class TextToVSLVideoResponse(BaseModel):
    normalized_text: str
    labels: list[str]
    unknown_words: list[str]
    model: str
    clips: list[VSLVideoClip]
    video_url: str


class SpeechToVSLVideoResponse(TextToVSLVideoResponse):
    transcript: str
    speech_model: str


class SentenceSegmentToken(BaseModel):
    text: str
    supported: bool
    label: str | None = None
    filename: str | None = None
    video_url: str | None = None
    suggestions: list[str] = Field(default_factory=list)


class SentenceSegmentResponse(BaseModel):
    original_text: str
    normalized_text: str
    tokens: list[SentenceSegmentToken]
    supported_count: int
    unsupported_count: int
    all_supported: bool


class WordLookupResponse(BaseModel):
    word: str
    found: bool
    label: str | None = None
    filename: str | None = None
    video_url: str | None = None
    suggestions: list[str] = Field(default_factory=list)


class VocabularySummaryResponse(BaseModel):
    dictionary_count: int
    recognition_count: int
    recognition_labels: list[str]
    sample_words: list[str]


class VocabularySearchItem(BaseModel):
    label: str
    filename: str
    video_url: str


async def read_upload(
    file: UploadFile,
    allowed_suffixes: set[str],
    max_size_mb: int,
    default_name: str,
) -> tuple[str, bytes]:
    suffix = Path(file.filename or default_name).suffix.lower()
    if suffix not in allowed_suffixes:
        supported = ", ".join(sorted(item.removeprefix(".").upper() for item in allowed_suffixes))
        raise HTTPException(status_code=415, detail=f"Chỉ hỗ trợ {supported}")
    limit = max_size_mb * 1024 * 1024
    content = await file.read(limit + 1)
    await file.close()
    if len(content) > limit:
        raise HTTPException(status_code=413, detail=f"File tối đa {max_size_mb} MB")
    if not content:
        raise HTTPException(status_code=422, detail="File rỗng")
    return suffix, content


app = FastAPI(
    title="SignMate VSL API",
    description="Speech/Text → VSL và Video VSL → Text.",
    version="0.4.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8080",
        "http://localhost:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/", include_in_schema=False)
def demo() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/health", tags=["system"])
def health() -> dict[str, str]:
    return {"status": "ok", "version": app.version}


@app.get("/api/v1/models/vsl/status", tags=["models"])
def vsl_model_status() -> dict:
    return recognizer.status


@app.get("/api/v1/models/speech/status", tags=["models"])
def speech_model_status() -> dict:
    return speech_recognizer.status


def find_video_clip(filename: str) -> Path | None:
    if not CLIP_FILENAME_PATTERN.fullmatch(filename):
        return None
    for directory in (FULL_DATA_DIR, FRONTEND_DATA_DIR):
        clip_path = directory / filename
        if clip_path.is_file() and clip_path.stat().st_size > 0:
            return clip_path
    return None


@app.api_route(
    "/api/v1/videos/clips/{filename}",
    methods=["GET", "HEAD"],
    tags=["videos"],
    summary="Phát video clip ký hiệu VSL gốc",
)
def get_video_clip(filename: str) -> FileResponse:
    if not CLIP_FILENAME_PATTERN.fullmatch(filename):
        raise HTTPException(status_code=400, detail="Tên file clip không hợp lệ")
    clip_path = find_video_clip(filename)
    if clip_path is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy video clip")
    return FileResponse(clip_path, media_type="video/mp4")



RECOGNITION_LABELS_100 = sorted([
    "An ủi", "Ban ngày", "Ban đêm", "Biết", "Biếu tặng", "Bàn tay", "Băn khoăn", "Bạn thân", "Bế mạc", "Bệnh nhân",
    "Bệnh viện", "Bộ y tế", "Chiều", "Cho", "Chúng ta", "Chán", "Chào", "Chạy", "Chấp nhận", "Chậm lại",
    "Con gấu", "Cám dỗ", "Có thể", "Cơ thể", "Cảm ơn", "Cần", "Cứu", "Cá", "Cách ly", "Dạy dỗ",
    "Dễ", "Ghét", "Giúp", "Ho", "Hy sinh", "Hâm mộ", "Hôm nay", "Họ", "Học sinh", "Khai báo",
    "Khu cách ly", "Khóc", "Khẩu trang", "Kết hôn", "Lo lắng", "Lây bệnh", "Mua", "Mời vào", "Nghe", "Nghỉ ngơi",
    "Ngón tay", "Nhà", "Nhận", "Nhầm", "Nhớ", "Nơi", "Nôn ói", "Nói xấu", "Nặng", "Phía sau",
    "Phạt", "Phỏng vấn", "Phục hồi", "Rau", "Rẽ phải", "Rẽ trái", "San sẻ", "Sốt", "Sử dụng", "Thích",
    "Thăm", "Thương", "Thất lạc", "Thức dậy", "Thức ăn", "Trưa", "Trường học", "Tôi", "Tập luyện", "Tối",
    "Uống", "Virus", "Vâng lời", "Xa", "Xe máy", "Xe đạp", "Xin lỗi", "Xin phép", "Xuất viện", "Xúc động",
    "Áp dụng", "Ô tô", "Ăn", "Ăn mừng", "Đi", "Đâu", "Đầu", "Đẹp", "Đồng ý", "Ủng hộ",
])


RECOGNITION_SAMPLE_DIR = Path(os.environ.get(
    "VSL_RECOGNITION_SAMPLE_DIR", str(BASE_DIR.parent / "HandSign" / "sample_videos")
))


RECOGNITION_LABELS_BY_KEY = {normalized_key(label): label for label in RECOGNITION_LABELS_100}


def playable_video(key: str, entry: dict | None) -> dict | None:
    if entry:
        for filename in entry["videos"]:
            if find_video_clip(filename) is not None:
                return {
                    "label": entry["label"],
                    "filename": filename,
                    "video_url": f"/api/v1/videos/clips/{filename}",
                }
    label = RECOGNITION_LABELS_BY_KEY.get(key)
    if label is None:
        return None
    source = RECOGNITION_SAMPLE_DIR / f"{label}.mp4"
    if not source.is_file() or source.stat().st_size == 0:
        return None
    return {
        "label": entry["label"] if entry else label,
        "filename": source.name,
        "video_url": f"/api/v1/videos/recognition/{quote(label, safe='')}",
    }


@app.get("/api/v1/videos/recognition/{label}", tags=["videos"])
def get_recognition_sample(label: str) -> FileResponse:
    # Only known labels may select a local file; never accept arbitrary paths.
    if label not in RECOGNITION_LABELS_100:
        raise HTTPException(404, "Không tìm thấy cử chỉ nhận diện")
    source = RECOGNITION_SAMPLE_DIR / f"{label}.mp4"
    if not source.is_file() or source.stat().st_size == 0:
        raise HTTPException(404, "Chưa có video mẫu cho cử chỉ này")
    fingerprint = f"{source.resolve()}:{source.stat().st_mtime_ns}:{source.stat().st_size}"
    cache_key = "recognition-" + hashlib.sha256(fingerprint.encode()).hexdigest()[:24]
    try:
        # Original reference clips use a codec browsers cannot play directly.
        playable = assemble_videos([{"path": source}], cache_key)
    except VideoAssemblyError as error:
        raise HTTPException(503, "Chưa thể chuyển đổi video mẫu để phát") from error
    return FileResponse(playable, media_type="video/mp4")


@app.get(
    "/api/v1/vocabulary/summary",
    response_model=VocabularySummaryResponse,
    tags=["vocabulary"],
    summary="Tổng quan từ vựng hỗ trợ cho tra cứu và nhận diện",
)
def vocabulary_summary() -> VocabularySummaryResponse:
    d = text_to_vsl_video_service.dictionary
    labels_dict = d._load()
    return VocabularySummaryResponse(
        dictionary_count=len(labels_dict),
        recognition_count=len(RECOGNITION_LABELS_100),
        recognition_labels=RECOGNITION_LABELS_100,
        sample_words=[
            "chào", "xin lỗi", "tạm biệt", "ban ngày", "ban đêm", "bàn tay",
            "địa chỉ", "tỉnh", "nhân viên", "tiếp tân", "không cần", "không nên",
        ],
    )


@app.get(
    "/api/v1/vocabulary/search",
    response_model=list[VocabularySearchItem],
    tags=["vocabulary"],
    summary="Tìm kiếm từ vựng trong từ điển video VSL",
)
def search_vocabulary(q: str = "", limit: int = 40) -> list[VocabularySearchItem]:
    q = q.strip()
    if not q:
        return []
    limit = max(1, min(limit, 100))
    d = text_to_vsl_video_service.dictionary
    candidate_labels = d.candidates(q, limit=limit)
    labels_dict = d._load()
    results = []
    for label in candidate_labels:
        key = normalized_key(label)
        video = playable_video(key, labels_dict.get(key))
        if video:
            results.append(VocabularySearchItem(**video))
    return results


@app.get(
    "/api/v1/vocabulary/word/{word}",
    response_model=WordLookupResponse,
    tags=["vocabulary"],
    summary="Tra cứu từ đơn trong từ điển video VSL",
)
def lookup_word(word: str) -> WordLookupResponse:
    word = word.strip()
    if not word:
        raise HTTPException(status_code=422, detail="Từ tra cứu không được để trống")
    d = text_to_vsl_video_service.dictionary
    labels_dict = d._load()
    key = normalized_key(word)
    key = {"0": normalized_key("0 (số không)")}.get(key, key)
    video = playable_video(key, labels_dict.get(key))
    if video:
        return WordLookupResponse(word=word, found=True, suggestions=[], **video)
    suggestions = d.candidates(word, limit=5)
    return WordLookupResponse(
        word=word,
        found=False,
        suggestions=suggestions,
    )


@app.post(
    "/api/v1/translate/segment-sentence",
    response_model=SentenceSegmentResponse,
    tags=["speech-or-text-to-vsl"],
    summary="Phân tích và tách câu thành chuỗi ký hiệu VSL",
)
def segment_sentence(payload: TextToVSLVideoRequest) -> SentenceSegmentResponse:
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Câu không được để trống")
    d = text_to_vsl_video_service.dictionary
    labels_dict = d._load()
    keys = labels_dict.keys() | RECOGNITION_LABELS_BY_KEY.keys()
    max_length = max((len(key.split()) for key in keys), default=1)
    words = normalized_key(text).split()
    tokens = []
    index = 0
    supported_count = 0
    unsupported_count = 0
    while index < len(words):
        found = None
        found_length = 0
        for length in range(min(max_length, len(words) - index), 0, -1):
            phrase = " ".join(words[index : index + length])
            if phrase in keys:
                found = playable_video(phrase, labels_dict.get(phrase))
                if found:
                    found_length = length
                    break
        if found:
            token_text = " ".join(words[index : index + found_length])
            tokens.append(
                SentenceSegmentToken(
                    text=token_text,
                    supported=True,
                    suggestions=[],
                    **found,
                )
            )
            supported_count += 1
            index += found_length
        else:
            unsupported_word = words[index]
            suggestions = d.candidates(unsupported_word, limit=3)
            tokens.append(
                SentenceSegmentToken(
                    text=unsupported_word,
                    supported=False,
                    label=None,
                    filename=None,
                    video_url=None,
                    suggestions=suggestions,
                )
            )
            unsupported_count += 1
            index += 1
    return SentenceSegmentResponse(
        original_text=text,
        normalized_text=" ".join(words),
        tokens=tokens,
        supported_count=supported_count,
        unsupported_count=unsupported_count,
        all_supported=(unsupported_count == 0 and supported_count > 0),
    )


@app.post(
    "/api/v1/translate/text-to-vsl-video",
    response_model=TextToVSLVideoResponse,
    tags=["speech-or-text-to-vsl"],
    summary="Chuẩn hóa text và ghép video VSL",
)
def translate_text_to_vsl_video(payload: TextToVSLVideoRequest) -> TextToVSLVideoResponse:
    try:
        if payload.exact:
            return TextToVSLVideoResponse(**text_to_vsl_video_service.translate_exact(payload.text))
        return TextToVSLVideoResponse(**text_to_vsl_video_service.translate(payload.text))
    except UnknownLearningSign as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except OllamaCloudError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except DatasetUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except VideoTooLarge as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except VideoAssemblyError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post(
    "/api/v1/translate/speech-to-vsl-video",
    response_model=SpeechToVSLVideoResponse,
    tags=["speech-or-text-to-vsl"],
    summary="Nhận dạng speech và ghép video VSL",
)
async def translate_speech_to_vsl_video(
    file: UploadFile = File(description="File ghi âm tiếng Việt"),
) -> SpeechToVSLVideoResponse:
    suffix, content = await read_upload(file, AUDIO_SUFFIXES, 25, "speech.webm")
    try:
        with tempfile.TemporaryDirectory(prefix="signmate-speech-") as directory:
            audio_path = Path(directory) / f"speech{suffix}"
            audio_path.write_bytes(content)
            transcript = await run_in_threadpool(speech_recognizer.transcribe, audio_path)
        result = await run_in_threadpool(text_to_vsl_video_service.translate, transcript)
        return SpeechToVSLVideoResponse(
            transcript=transcript,
            speech_model=speech_recognizer.model_name,
            **result,
        )
    except AudioDecodeError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except SpeechRecognizerUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except OllamaCloudError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except DatasetUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except VideoTooLarge as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    except VideoAssemblyError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post(
    "/api/v1/translate/video-to-text",
    response_model=VideoToTextResponse,
    tags=["video-to-text"],
    summary="Nhận diện video VSL và tạo câu tiếng Việt",
)
async def translate_video_to_text(
    file: UploadFile = File(description="Video chứa một hoặc nhiều ký hiệu VSL"),
    segment_seconds: float = Form(default=4.0, ge=1.0, le=15.0),
    expected_signs: int = Form(default=0, ge=0, le=30),
    min_confidence: float = Form(default=0.35, ge=0, le=1),
) -> VideoToTextResponse:
    suffix, content = await read_upload(file, VIDEO_SUFFIXES, 100, "video.mp4")
    try:
        with tempfile.TemporaryDirectory(prefix="signmate-video-text-") as directory:
            video_path = Path(directory) / f"video{suffix}"
            video_path.write_bytes(content)
            result = await run_in_threadpool(
                video_to_text_service.translate,
                video_path,
                segment_seconds,
                expected_signs,
                min_confidence,
            )
        return VideoToTextResponse(filename=file.filename or "video", **result)
    except VideoDecodeError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except NoSignsRecognized as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RecognizerUnavailable as exc:
        raise HTTPException(status_code=503, detail=f"Model chưa sẵn sàng: {exc}") from exc
    except OllamaCloudError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
