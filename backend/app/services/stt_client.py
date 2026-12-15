"""Client for calling Gipformer STT model service.

Adapted from D:\\VoiceAgent\\voice-service\\callbot_voice\\listen\\stt.py
"""

from __future__ import annotations

import logging
import httpx

from app.config import settings

logger = logging.getLogger("stt-client")


class STTClient:
    def __init__(self, base_url: str | None = None, model: str | None = None):
        self.base_url = (base_url or settings.stt_base_url).rstrip("/")
        self.model = model or settings.stt_model
        self._client: httpx.AsyncClient | None = None

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=15.0)
        return self._client

    async def transcribe_details(self, wav_bytes: bytes) -> dict:
        client = self._get_client()
        response = await client.post(
            f"{self.base_url}/v1/audio/transcriptions",
            files={"file": ("speech.wav", wav_bytes, "audio/wav")},
            data={"language": "vi", "model": self.model},
        )
        response.raise_for_status()
        return response.json()

    async def transcribe_wav(self, wav_bytes: bytes, language: str = "vi") -> str:
        """Send WAV audio bytes to Gipformer STT service and return lowercase Vietnamese text."""
        url = f"{self.base_url}/v1/audio/transcriptions"
        try:
            client = self._get_client()
            response = await client.post(
                url,
                files={"file": ("speech.wav", wav_bytes, "audio/wav")},
                data={"language": language or "vi", "model": self.model},
            )
            response.raise_for_status()
            data = response.json()
            text = data.get("text", "")
            if isinstance(text, str):
                return text.strip().lower()
            return ""
        except httpx.ConnectError:
            logger.warning("Could not connect to Gipformer STT at %s. Service might be starting up.", url)
            return ""
        except Exception as exc:
            logger.error("STT transcription error: %s", exc)
            return ""

    async def check_health(self) -> dict:
        url = f"{self.base_url}/health"
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(url)
                return resp.json()
        except Exception as exc:
            return {"status": "unreachable", "error": str(exc)}
