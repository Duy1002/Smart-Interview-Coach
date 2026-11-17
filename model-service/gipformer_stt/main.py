"""OpenAI-compatible transcription API on sherpa-onnx + Gipformer."""

from __future__ import annotations

import io
import asyncio
import logging
import os
from contextlib import asynccontextmanager

import numpy as np
import soundfile as sf
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from gipformer_stt.recognizer import REPO_IDS, create_recognizer, resolve_model_paths

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("gipformer-stt")

STT_VERSION = os.getenv("STT_VERSION", "1.5")
STT_QUANTIZE = os.getenv("STT_QUANTIZE", "fp32")
STT_PROVIDER = os.getenv("STT_PROVIDER", "cpu")
STT_MODEL_DIR = os.getenv("STT_MODEL_DIR") or None
STT_THREADS = int(os.getenv("STT_THREADS", "4"))
STT_DECODING = os.getenv("STT_DECODING", "modified_beam_search")
MODEL_ID = f"gipformer-{STT_VERSION}"
decode_lock = asyncio.Lock()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing Gipformer STT (version=%s, quantize=%s, provider=%s)", STT_VERSION, STT_QUANTIZE, STT_PROVIDER)
    try:
        paths = resolve_model_paths(version=STT_VERSION, quantize=STT_QUANTIZE, model_dir=STT_MODEL_DIR)
        app.state.recognizer = create_recognizer(
            paths,
            provider=STT_PROVIDER,
            num_threads=STT_THREADS,
            decoding_method=STT_DECODING,
        )
        app.state.is_ready = True
        logger.info("Gipformer STT model successfully loaded and ready.")
    except Exception as exc:
        logger.error("Failed to load Gipformer model: %s", exc, exc_info=True)
        app.state.recognizer = None
        app.state.is_ready = False
    yield


app = FastAPI(title="Smart Interview Coach - Gipformer STT Service", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    ready = getattr(app.state, "is_ready", False)
    return {
        "status": "ok" if ready else "initializing",
        "ready": ready,
        "model": MODEL_ID,
        "repo": REPO_IDS.get(STT_VERSION, "unknown"),
        "provider": STT_PROVIDER,
        "engine": "sherpa-onnx",
    }


@app.get("/v1/models")
def models() -> dict:
    return {"object": "list", "data": [{"id": MODEL_ID, "object": "model", "owned_by": "g-group-ai-lab"}]}


@app.post("/v1/audio/transcriptions")
async def transcriptions(
    file: UploadFile = File(...),
    model: str = Form(default=MODEL_ID),
    language: str = Form(default="vi"),
) -> JSONResponse:
    if not getattr(app.state, "is_ready", False) or app.state.recognizer is None:
        raise HTTPException(503, "STT model is not ready yet or failed to load")

    raw = await file.read()
    if not raw:
        raise HTTPException(400, "empty audio")
    try:
        samples, rate = sf.read(io.BytesIO(raw), dtype="float32")
    except Exception as exc:
        raise HTTPException(400, f"cannot decode audio: {exc}") from exc

    if samples.ndim > 1:
        samples = samples.mean(axis=1)

    def decode():
        stream = app.state.recognizer.create_stream()
        stream.accept_waveform(int(rate), np.ascontiguousarray(samples))
        app.state.recognizer.decode_streams([stream])
        return stream.result.text, list(stream.result.tokens), list(stream.result.timestamps)
    async with decode_lock:
        text, tokens, timestamps = await asyncio.to_thread(decode)
    return JSONResponse({
        "text": text.strip().lower(),
        "language": language or "vi",
        "model": model or MODEL_ID,
        "tokens": tokens,
        "timestamps": timestamps
    })
