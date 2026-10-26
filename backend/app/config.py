"""Central configuration for Smart Interview Coach Backend."""

import os
from pydantic import BaseModel


class Settings(BaseModel):
    # Service URLs
    stt_base_url: str = os.getenv("STT_BASE_URL", "http://model-service:8091")
    stt_model: str = os.getenv("STT_MODEL", "gipformer-1.5")
    
    # Audio streaming parameters
    audio_sample_rate: int = int(os.getenv("AUDIO_SAMPLE_RATE", "16000"))
    vad_silence_threshold_rms: float = float(os.getenv("VAD_SILENCE_RMS", "450.0"))
    vad_speech_start_chunks: int = int(os.getenv("VAD_START_CHUNKS", "2"))
    vad_silence_duration_sec: float = float(os.getenv("VAD_SILENCE_SEC", "0.65"))
    min_speech_duration_sec: float = float(os.getenv("MIN_SPEECH_DURATION_SEC", "0.8"))
    
    # Speech Metrics Thresholds
    target_wpm_min: float = float(os.getenv("TARGET_WPM_MIN", "110.0"))
    target_wpm_max: float = float(os.getenv("TARGET_WPM_MAX", "165.0"))
    wpm_slow_alert_threshold: float = float(os.getenv("WPM_SLOW_THRESHOLD", "90.0"))
    wpm_fast_alert_threshold: float = float(os.getenv("WPM_FAST_THRESHOLD", "180.0"))
    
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
    
    # Alert & Cooldown Control
    cooldown_seconds: float = 15.0
    max_alerts_per_period: int = 3
    alert_period_seconds: float = 300.0  # 5 minutes
    alert_display_seconds: float = 3.0

    # LLM Settings
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    llm_model: str = os.getenv("LLM_MODEL", "gemini-3.8-flash")


settings = Settings()
