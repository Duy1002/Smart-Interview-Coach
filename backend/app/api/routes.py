"""REST API routes for Smart Interview Coach."""

from fastapi import APIRouter
from app.config import settings
from app.core.questions import get_all_questions
from app.services.stt_client import STTClient

router = APIRouter()
stt_client = STTClient()


@router.get("/health")
async def health_check():
    stt_health = await stt_client.check_health()
    return {
        "status": "ok",
        "service": "Smart Interview Coach Backend",
        "stt_service": stt_health,
    }


@router.get("/api/questions")
def list_questions():
    return {
        "questions": get_all_questions()
    }


@router.get("/api/config")
def get_system_config():
    return {
        "target_wpm_range": [settings.target_wpm_min, settings.target_wpm_max],
        "vietnamese_fillers": settings.vietnamese_fillers,
        "cooldown_seconds": settings.cooldown_seconds,
        "max_alerts_per_period": settings.max_alerts_per_period,
        "deviation_trigger_sec": settings.deviation_trigger_sec,
    }
