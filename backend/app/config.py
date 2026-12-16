"""Central configuration for Smart Interview Coach Backend."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Mapping
from dotenv import load_dotenv
from pydantic import BaseModel, Field, model_validator

# Load the repository .env for local runs; deployment variables take precedence.
_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(_ENV_FILE, override=False)

_ENV_MAP: dict[str, str] = {
    "stt_base_url": "STT_BASE_URL",
    "stt_model": "STT_MODEL",
    "silero_threshold": "SILERO_THRESHOLD",
    "silero_min_speech_sec": "SILERO_MIN_SPEECH_SEC",
    "audio_gap_threshold_sec": "AUDIO_GAP_THRESHOLD_SEC",
    "vision_max_gap_sec": "VISION_MAX_GAP_SEC",
    "audio_sample_rate": "AUDIO_SAMPLE_RATE",
    "vad_speech_start_chunks": "VAD_START_CHUNKS",
    "vad_silence_duration_sec": "VAD_SILENCE_SEC",
    "wpm_window_sec": "WPM_WINDOW_SEC",
    "target_wpm_min": "TARGET_WPM_MIN",
    "target_wpm_max": "TARGET_WPM_MAX",
    "wpm_slow_alert_threshold": "WPM_SLOW_THRESHOLD",
    "wpm_fast_alert_threshold": "WPM_FAST_THRESHOLD",
    "deviation_window_sec": "DEVIATION_WINDOW_SEC",
    "deviation_trigger_sec": "DEVIATION_TRIGGER_SEC",
    "cooldown_seconds": "COOLDOWN_SECONDS",
    "max_alerts_per_period": "MAX_ALERTS_PER_PERIOD",
    "alert_period_seconds": "ALERT_PERIOD_SECONDS",
    "alert_display_seconds": "ALERT_DISPLAY_SECONDS",
    "alert_sound_enabled": "ALERT_SOUND_ENABLED",
    "llm_api_base_url": "LLM_API_BASE_URL",
    "llm_model": "LLM_MODEL",
    "llm_api_keys": "LLM_API_KEYS",
    "llm_backup_api_base_url": "LLM_BACKUP_API_BASE_URL",
    "llm_backup_model": "LLM_BACKUP_MODEL",
    "llm_backup_api_keys": "LLM_BACKUP_API_KEYS",
    "llm_max_tokens": "LLM_MAX_TOKENS",
    "llm_timeout_sec": "LLM_TIMEOUT_SEC",
}


class Settings(BaseModel):
    # Service URLs
    stt_base_url: str = "http://model-service:8091"
    stt_model: str = "gipformer-1.5"

    # Audio streaming parameters
    silero_threshold: float = Field(default=0.58, gt=0, lt=1)
    silero_min_speech_sec: float = Field(default=0.45, gt=0)
    audio_gap_threshold_sec: float = Field(default=1.0, gt=0)
    vision_max_gap_sec: float = Field(default=1.0, gt=0)
    audio_sample_rate: int = Field(default=16000, gt=0)
    vad_speech_start_chunks: int = Field(default=1, ge=1)
    vad_silence_duration_sec: float = Field(default=0.65, gt=0)

    # Speech Metrics Thresholds
    wpm_window_sec: float = Field(default=5.0, ge=5, le=20)
    target_wpm_min: float = Field(default=110.0, gt=0)
    target_wpm_max: float = Field(default=175.0, gt=0)
    wpm_slow_alert_threshold: float = Field(default=90.0, gt=0)
    wpm_fast_alert_threshold: float = Field(default=195.0, gt=0)

    # Filler Words
    vietnamese_fillers: list[str] = [
        "ừm", "ừ", "à", "ờ", "ờm", "hừm", "hm", "hmm", "ồ", "á", "thì là"
    ]

    # Vision & Head Pose Rules
    deviation_window_sec: float = Field(default=4.0, gt=0)
    deviation_trigger_sec: float = Field(default=3.0, gt=0)

    # Alert & Cooldown Control (HCI Week 6 Unified Rules)
    cooldown_seconds: float = Field(default=15.0, gt=0)
    max_alerts_per_period: int = Field(default=3, ge=1)
    alert_period_seconds: float = Field(default=300.0, gt=0)  # 5 minutes
    alert_display_seconds: float = Field(default=3.0, gt=0)
    alert_sound_enabled: bool = False

    # LLM Settings
    llm_api_base_url: str = "https://api.xah.io/v1"
    llm_model: str = "deepseek-v4.1-flash"
    llm_api_keys: str = ""
    llm_backup_api_base_url: str = ""
    llm_backup_model: str = ""
    llm_backup_api_keys: str = ""
    llm_max_tokens: int = Field(default=2048, gt=0)
    llm_timeout_sec: float = Field(default=8.0, gt=0)

    @model_validator(mode="after")
    def _validate_cross_field_invariants(self) -> "Settings":
        if not (
            self.wpm_slow_alert_threshold
            < self.target_wpm_min
            < self.target_wpm_max
            < self.wpm_fast_alert_threshold
        ):
            raise ValueError(
                "WPM thresholds must satisfy: "
                "wpm_slow_alert_threshold < target_wpm_min < target_wpm_max < wpm_fast_alert_threshold"
            )
        if self.deviation_trigger_sec > self.deviation_window_sec:
            raise ValueError("deviation_trigger_sec must be <= deviation_window_sec")
        return self

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None, **overrides: object) -> "Settings":
        source = os.environ if env is None else env
        data: dict[str, object] = {}
        for field_name, env_name in _ENV_MAP.items():
            raw = source.get(env_name)
            if raw is not None and raw != "":
                if field_name == "alert_sound_enabled":
                    data[field_name] = raw.strip().lower() in ("1", "true", "yes")
                else:
                    data[field_name] = raw
        data.update(overrides)
        return cls(**data)


settings = Settings.from_env()
