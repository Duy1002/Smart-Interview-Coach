"""Central configuration for Smart Interview Coach Backend."""

import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic import BaseModel, Field

# Load the repository .env for local runs; deployment variables take precedence.
load_dotenv(Path(__file__).resolve().parents[2] / ".env", override=False)


class Settings(BaseModel):
    # Service URLs
    stt_base_url: str = os.getenv("STT_BASE_URL", "http://model-service:8091")
    stt_model: str = os.getenv("STT_MODEL", "gipformer-1.5")

    # Audio streaming parameters
    silero_threshold: float = Field(default=float(os.getenv("SILERO_THRESHOLD", "0.58")), gt=0, lt=1)
    silero_min_speech_sec: float = Field(default=float(os.getenv("SILERO_MIN_SPEECH_SEC", "0.45")), gt=0)
    audio_sample_rate: int = int(os.getenv("AUDIO_SAMPLE_RATE", "16000"))
    vad_silence_threshold_rms: float = float(os.getenv("VAD_SILENCE_RMS", "450.0"))
    vad_speech_start_chunks: int = int(os.getenv("VAD_START_CHUNKS", "2"))
    vad_silence_duration_sec: float = float(os.getenv("VAD_SILENCE_SEC", "0.65"))
    min_speech_duration_sec: float = float(os.getenv("MIN_SPEECH_DURATION_SEC", "0.8"))

    # Speech Metrics Thresholds
    wpm_window_sec: float = Field(default=float(os.getenv("WPM_WINDOW_SEC", "5")), ge=5, le=20)
    target_wpm_min: float = float(os.getenv("TARGET_WPM_MIN", "110.0"))
    target_wpm_max: float = float(os.getenv("TARGET_WPM_MAX", "175.0"))
    wpm_slow_alert_threshold: float = float(os.getenv("WPM_SLOW_THRESHOLD", "90.0"))
    wpm_fast_alert_threshold: float = float(os.getenv("WPM_FAST_THRESHOLD", "195.0"))

    # Filler Words
    vietnamese_fillers: list[str] = [
        "ừm", "ừ", "à", "ờ", "ờm", "hừm", "hm", "hmm", "ồ", "á", "thì là"
    ]
    filler_alert_window_sec: float = 15.0
    filler_alert_threshold_count: int = 3

    # Vision & Head Pose Rules (Sync with Duy's configuration)
    yaw_threshold_deg: float = 25.0
    pitch_threshold_deg: float = 20.0
    deviation_window_sec: float = 6.0
    deviation_trigger_sec: float = 5.0
    vision_max_gap_sec: float = Field(default=float(os.getenv("VISION_MAX_GAP_SEC", "1.0")), gt=0)

    # Alert & Cooldown Control (HCI Week 6 Unified Rules)
    cooldown_seconds: float = float(os.getenv("COOLDOWN_SECONDS", "15.0"))
    max_alerts_per_period: int = int(os.getenv("MAX_ALERTS_PER_PERIOD", "3"))
    alert_period_seconds: float = float(os.getenv("ALERT_PERIOD_SECONDS", "300.0"))  # 5 minutes
    alert_display_seconds: float = float(os.getenv("ALERT_DISPLAY_SECONDS", "3.0"))
    alert_sound_enabled: bool = os.getenv("ALERT_SOUND_ENABLED", "false").lower() in ("1", "true", "yes")

    # LLM Settings
    llm_api_base_url: str = os.getenv("LLM_API_BASE_URL", "https://api.xah.io/v1")
    llm_model: str = os.getenv("LLM_MODEL", "mainnewnol/gpt-oss-120b")
    llm_api_keys: str = os.getenv("LLM_API_KEYS", "")
    llm_backup_api_base_url: str = os.getenv("LLM_BACKUP_API_BASE_URL", "")
    llm_backup_model: str = os.getenv("LLM_BACKUP_MODEL", "")
    llm_backup_api_keys: str = os.getenv("LLM_BACKUP_API_KEYS", "")
    llm_max_tokens: int = Field(default=int(os.getenv("LLM_MAX_TOKENS", "2048")), gt=0)
    llm_timeout_sec: float = Field(default=float(os.getenv("LLM_TIMEOUT_SEC", "8")), gt=0)
    # Kept for backward compatibility if needed
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")


settings = Settings()
