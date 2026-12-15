"""REST API routes for Smart Interview Coach."""

from typing import Optional
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response, StreamingResponse
from app.config import settings
from app.core.questions import (
    DEFAULT_SCENARIO_ID,
    get_all_scenarios,
    get_scenario_by_id,
)
from app.services.stt_client import STTClient

router = APIRouter()
stt_client = STTClient()


@router.get("/health")
async def health_check():
    stt_health = await stt_client.check_health()
    from app.services.silero import _load_session
    try:
        _load_session()
        vad_health = {"status": "ok", "engine": "silero", "sample_rate_hz": settings.audio_sample_rate}
    except Exception:
        vad_health = {"status": "unavailable", "engine": "silero"}
    stt_ok = isinstance(stt_health, dict) and stt_health.get("status") == "ok"
    vad_ok = vad_health.get("status") == "ok"
    overall_status = "ok" if (stt_ok and vad_ok) else "degraded"
    return {
        "status": overall_status,
        "service": "Smart Interview Coach Backend",
        "stt_service": stt_health,
        "vad": vad_health,
    }


@router.get("/api/scenarios")
def list_scenarios():
    """List all available interview scenarios."""
    return {
        "scenarios": get_all_scenarios()
    }


@router.get("/api/scenarios/{scenario_id}")
def get_scenario(scenario_id: str):
    """Get details and question list of a specific scenario."""
    scenario = get_scenario_by_id(scenario_id)
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario not found")
    return scenario


@router.get("/api/questions")
def list_questions(scenario: Optional[str] = Query(None, description="Scenario ID (e.g. ai_intern, general_hr)")):
    """Return questions for a specific scenario or default scenario."""
    resolved_id = scenario if (scenario and get_scenario_by_id(scenario)) else DEFAULT_SCENARIO_ID
    resolved_scenario = get_scenario_by_id(resolved_id)
    return {
        "scenario": resolved_id,
        "questions": resolved_scenario.questions if resolved_scenario else [],
    }


@router.get("/api/config")
def get_system_config():
    return {
        "target_wpm_range": [settings.target_wpm_min, settings.target_wpm_max],
        "vietnamese_fillers": settings.vietnamese_fillers,
        "cooldown_seconds": settings.cooldown_seconds,
        "max_alerts_per_period": settings.max_alerts_per_period,
        "alert_period_seconds": settings.alert_period_seconds,
        "alert_display_seconds": settings.alert_display_seconds,
        "deviation_trigger_sec": settings.deviation_trigger_sec,
        "alert_sound_enabled": settings.alert_sound_enabled,
    }


class FollowupRequest(BaseModel):
    current_question: str
    candidate_answer: str
    scenario: Optional[str] = "ai_intern"
    previous_followups: list[str] = Field(default_factory=list)
    api_key: Optional[str] = None


@router.post("/api/generate-followup")
async def generate_followup(payload: FollowupRequest):
    """
    Generate an in-depth follow-up question based on candidate's spoken response
    using LLM or contextual fallback heuristics.
    """
    from app.services.llm_coach import llm_coach

    result = await llm_coach.generate_followup(
        current_question=payload.current_question,
        candidate_answer=payload.candidate_answer,
        scenario=payload.scenario or "ai_intern",
        previous_followups=payload.previous_followups,
        custom_api_key=payload.api_key or "",
    )
    return result


class TTSRequest(BaseModel):
    text: str
    voice: Optional[str] = None


@router.post("/api/tts")
async def synthesize_tts(payload: TTSRequest):
    """Synthesize Vietnamese/Bilingual speech WAV using local VieNeu-TTS (ONNX CPU)."""
    text = (payload.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text is required for TTS")

    from app.services.tts_service import synthesize_wav

    try:
        wav_bytes = await synthesize_wav(text=text, voice=payload.voice)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"VieNeu-TTS synthesis failed: {exc}") from exc

    if not wav_bytes:
        raise HTTPException(status_code=502, detail="VieNeu-TTS returned empty audio")

    return Response(content=wav_bytes, media_type="audio/wav")


@router.post("/api/tts/stream")
async def synthesize_tts_stream(payload: TTSRequest):
    """Stream raw PCM16 mono audio chunks (48kHz) for ultra-low first-audio latency."""
    text = (payload.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text is required for TTS")

    from app.services.tts_service import get_sample_rate, stream_pcm16

    return StreamingResponse(
        stream_pcm16(text=text, voice=payload.voice),
        media_type="application/octet-stream",
        headers={
            "X-Sample-Rate": str(get_sample_rate()),
            "Cache-Control": "no-cache",
        },
    )
