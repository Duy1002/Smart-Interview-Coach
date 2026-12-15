"""Local Vietnamese/Bilingual TTS service powered by VieNeu-TTS (ONNX CPU) with persistent disk WAV cache."""

from __future__ import annotations

import asyncio
import hashlib
import io
import logging
import os
from pathlib import Path
import queue
import threading
import wave
from typing import AsyncGenerator, Optional

import numpy as np

logger = logging.getLogger(__name__)

_MODEL_LOCK = threading.Lock()
_TTS_INSTANCE = None
_WAV_CACHE: dict[tuple[str, str], bytes] = {}
_WAV_CACHE_MAX = 80
_DEFAULT_SAMPLE_RATE = 48000
_DEFAULT_VOICE = "Trúc Ly"
_CACHE_VERSION = "v2_norm"
_DISK_CACHE_DIR = Path(os.environ.get("TTS_CACHE_DIR", "/root/.cache/huggingface/vieneu_wav_cache"))
_STABLE_INFER_KWARGS = {
    "temperature": 0.55,
    "top_p": 0.9,
    "repetition_penalty": 1.15,
}


def _get_tts_instance():
    """Lazily initialize VieNeu-TTS ONNX engine once per process."""
    global _TTS_INSTANCE
    if _TTS_INSTANCE is not None:
        return _TTS_INSTANCE

    from vieneu import Vieneu

    try:
        logger.info("Loading VieNeu-TTS (ONNX CPU, int8)...")
        _TTS_INSTANCE = Vieneu(precision="int8")
    except TypeError:
        logger.info("Loading VieNeu-TTS (default ONNX CPU)...")
        _TTS_INSTANCE = Vieneu()
    logger.info("VieNeu-TTS loaded successfully (sr=%s).", getattr(_TTS_INSTANCE, "sample_rate", _DEFAULT_SAMPLE_RATE))
    return _TTS_INSTANCE


def get_sample_rate() -> int:
    if _TTS_INSTANCE is not None:
        return int(getattr(_TTS_INSTANCE, "sample_rate", _DEFAULT_SAMPLE_RATE) or _DEFAULT_SAMPLE_RATE)
    return _DEFAULT_SAMPLE_RATE


def _disk_cache_path(clean_text: str, clean_voice: str) -> Path:
    digest = hashlib.sha256(f"{_CACHE_VERSION}|{clean_voice}|{clean_text}".encode("utf-8")).hexdigest()
    return _DISK_CACHE_DIR / f"{digest}.wav"


def _load_cached_wav(cache_key: tuple[str, str]) -> Optional[bytes]:
    mem = _WAV_CACHE.get(cache_key)
    if mem is not None:
        return mem
    path = _disk_cache_path(cache_key[0], cache_key[1])
    try:
        if path.is_file() and path.stat().st_size > 44:
            data = path.read_bytes()
            if len(_WAV_CACHE) >= _WAV_CACHE_MAX:
                _WAV_CACHE.pop(next(iter(_WAV_CACHE)))
            _WAV_CACHE[cache_key] = data
            return data
    except Exception:
        pass
    return None


def _save_cached_wav(cache_key: tuple[str, str], wav_bytes: bytes) -> None:
    if len(_WAV_CACHE) >= _WAV_CACHE_MAX:
        _WAV_CACHE.pop(next(iter(_WAV_CACHE)))
    _WAV_CACHE[cache_key] = wav_bytes
    try:
        _DISK_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        path = _disk_cache_path(cache_key[0], cache_key[1])
        tmp_path = path.with_suffix(".wav.tmp")
        tmp_path.write_bytes(wav_bytes)
        tmp_path.replace(path)
    except Exception as exc:
        logger.debug("Could not persist TTS WAV cache to disk: %s", exc)


def _normalize_waveform(audio: np.ndarray, target_rms: float = 0.14) -> np.ndarray:
    """Remove DC offset and apply gentle RMS loudness normalization with soft peak limiting."""
    arr = np.asarray(audio, dtype=np.float32).squeeze()
    if arr.size == 0:
        return arr
    arr = arr - float(np.mean(arr))
    rms = float(np.sqrt(np.mean(arr * arr)))
    if rms > 1e-4:
        gain = min(target_rms / rms, 3.0)
        arr = arr * gain
    peak = float(np.max(np.abs(arr)))
    if peak > 0.92:
        arr = arr * (0.92 / peak)
    return np.clip(arr, -1.0, 1.0)


def _float_to_pcm16_bytes(audio: np.ndarray, normalize: bool = True) -> bytes:
    arr = _normalize_waveform(audio) if normalize else np.clip(np.asarray(audio, dtype=np.float32).squeeze(), -1.0, 1.0)
    return (arr * 32767.0).astype(np.int16).tobytes()


def _pcm16_to_wav_bytes(pcm16_bytes: bytes, sample_rate: int) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm16_bytes)
    return buf.getvalue()


def _synthesize_sync(text: str, voice: Optional[str] = None) -> bytes:
    with _MODEL_LOCK:
        tts = _get_tts_instance()
        chosen_voice = voice or _DEFAULT_VOICE
        audio = tts.infer(text=text, voice=chosen_voice, **_STABLE_INFER_KWARGS)
        sample_rate = int(getattr(tts, "sample_rate", _DEFAULT_SAMPLE_RATE) or _DEFAULT_SAMPLE_RATE)
        return _pcm16_to_wav_bytes(_float_to_pcm16_bytes(audio, normalize=True), sample_rate)


async def synthesize_wav(text: str, voice: Optional[str] = None) -> bytes:
    """Synthesize Vietnamese/English speech to normalized WAV bytes with RAM + disk caching."""
    clean_text = text.strip()
    clean_voice = (voice or _DEFAULT_VOICE).strip()
    cache_key = (clean_text, clean_voice)

    cached = _load_cached_wav(cache_key)
    if cached is not None:
        return cached

    wav_bytes = await asyncio.to_thread(_synthesize_sync, clean_text, clean_voice)
    _save_cached_wav(cache_key, wav_bytes)
    return wav_bytes


async def prewarm_tts() -> None:
    """Pre-load VieNeu-TTS and pre-cache all static scenario questions to disk in the background."""
    def _load_only():
        with _MODEL_LOCK:
            _get_tts_instance()

    try:
        await asyncio.to_thread(_load_only)
    except Exception as exc:
        logger.warning("VieNeu-TTS startup pre-warm failed: %s", exc)
        return

    # Pre-synthesize static interview questions one by one (releasing lock + sleeping briefly between items)
    try:
        from app.core.questions import get_all_scenarios, get_questions_by_scenario

        for sc in get_all_scenarios():
            sc_id = getattr(sc, "id", None) or (sc.get("id") if isinstance(sc, dict) else None)
            if not sc_id:
                continue
            for q in get_questions_by_scenario(sc_id):
                raw_text = getattr(q, "text", None) or (q.get("text") if isinstance(q, dict) else "")
                q_text = (raw_text or "").strip()
                if not q_text:
                    continue
                cache_key = (q_text, _DEFAULT_VOICE)
                if _load_cached_wav(cache_key) is not None:
                    continue
                wav_bytes = await asyncio.to_thread(_synthesize_sync, q_text, _DEFAULT_VOICE)
                _save_cached_wav(cache_key, wav_bytes)
                await asyncio.sleep(0.05)
        logger.info("All static scenario questions are pre-cached on disk for instant 0ms TTS.")
    except Exception as exc:
        logger.warning("Background static question pre-cache stopped early: %s", exc)


async def stream_pcm16(text: str, voice: Optional[str] = None) -> AsyncGenerator[bytes, None]:
    """Stream raw PCM16 mono chunks (48kHz) from VieNeu-TTS infer_stream with steady gain."""
    clean_text = text.strip()
    clean_voice = (voice or _DEFAULT_VOICE).strip()
    cache_key = (clean_text, clean_voice)

    cached = _load_cached_wav(cache_key)
    if cached is not None and len(cached) > 44:
        yield cached[44:]
        return

    chunk_queue: queue.Queue[bytes | Exception | None] = queue.Queue()

    def _producer() -> None:
        collected_raw: list[np.ndarray] = []
        try:
            with _MODEL_LOCK:
                tts = _get_tts_instance()
                sample_rate = int(getattr(tts, "sample_rate", _DEFAULT_SAMPLE_RATE) or _DEFAULT_SAMPLE_RATE)

                if hasattr(tts, "infer_stream"):
                    running_gain = 1.0
                    for chunk in tts.infer_stream(text=clean_text, voice=clean_voice, **_STABLE_INFER_KWARGS):
                        arr = np.asarray(chunk, dtype=np.float32).squeeze()
                        if arr.size == 0:
                            continue
                        collected_raw.append(arr)
                        rms = float(np.sqrt(np.mean(arr * arr)))
                        if rms > 0.01:
                            desired_gain = min(0.14 / rms, 2.5)
                            running_gain = 0.75 * running_gain + 0.25 * desired_gain
                        scaled = arr * running_gain
                        peak = float(np.max(np.abs(scaled)))
                        if peak > 0.92:
                            scaled = scaled * (0.92 / peak)
                        chunk_queue.put(_float_to_pcm16_bytes(scaled, normalize=False))
                else:
                    audio = tts.infer(text=clean_text, voice=clean_voice, **_STABLE_INFER_KWARGS)
                    arr = np.asarray(audio, dtype=np.float32).squeeze()
                    if arr.size > 0:
                        collected_raw.append(arr)
                        chunk_queue.put(_float_to_pcm16_bytes(arr, normalize=True))

                if collected_raw:
                    full_audio = np.concatenate(collected_raw)
                    _save_cached_wav(cache_key, _pcm16_to_wav_bytes(_float_to_pcm16_bytes(full_audio, normalize=True), sample_rate))
        except Exception as exc:
            chunk_queue.put(exc)
        finally:
            chunk_queue.put(None)

    worker = threading.Thread(target=_producer, daemon=True)
    worker.start()

    while True:
        item = await asyncio.to_thread(chunk_queue.get)
        if item is None:
            break
        if isinstance(item, Exception):
            raise item
        yield item
