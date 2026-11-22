"""Alert Engine: Sliding window, Cooldown, and Quota Rate Limiting.

Enforces HCI design rules from project specification (Tuần 6 Unified Rules):
- Cooldown >= 15 seconds between alerts of the same type/category.
- Maximum 3 real-time alerts per 5 minutes (300 seconds).
- Log all suppressed alert events with specific reasons (mode_a, quota_exceeded, cooldown_active).
- No sound by default (visual-only calm alert).
- Support Mode A (report only) vs Mode B (real-time feedback + report).
"""

from __future__ import annotations

import logging
import time
from collections import deque
from typing import Optional

from app.config import settings

logger = logging.getLogger("alert-engine")


class AlertItem:
    def __init__(
        self,
        category: str,
        code: str,
        message: str,
        timestamp: float,
        sound: bool = False,
        start_time: float | None = None,
        end_time: float | None = None,
        duration: float | None = None,
    ):
        self.category = category  # "vision" or "speech"
        self.code = code
        self.message = message
        self.timestamp = timestamp
        self.sound = sound
        self.start_time = timestamp if start_time is None else start_time
        self.end_time = timestamp if end_time is None else end_time
        self.duration = round(self.end_time - self.start_time, 2) if duration is None else duration

    def to_dict(self) -> dict:
        return {
            "category": self.category,
            "code": self.code,
            "type": self.code,  # Unified type alias
            "message": self.message,
            "timestamp": round(self.timestamp, 2),
            "start_time": round(self.start_time, 2),
            "end_time": round(self.end_time, 2),
            "duration": round(self.duration, 2),
            "visible": True,
            "status": "visible",
            "reason": "dispatched",
            "sound": self.sound,
        }


class AlertEngine:
    def __init__(self, mode: str = "B"):
        self.mode = mode.upper()  # "A" or "B"
        self.last_alert_time_by_category: dict[str, float] = {}
        self.last_alert_time_by_code: dict[str, float] = {}
        self.alert_history = deque()  # stores timestamps of dispatched alerts in 5 min
        self.total_alerts_dispatched = 0
        self.dispatched_alerts: list[dict] = []
        self.suppressed_alerts: list[dict] = []
        self.all_alert_events: list[dict] = []

    def _record_suppression(
        self,
        category: str,
        code: str,
        message: str,
        session_elapsed_sec: float,
        reason: str,
        detail: str,
        start_time: float | None = None,
        end_time: float | None = None,
        duration: float | None = None,
    ) -> dict:
        actual_end = round(session_elapsed_sec if end_time is None else end_time, 2)
        actual_start = round(actual_end - (duration or 0.0) if start_time is None else start_time, 2)
        actual_duration = round(actual_end - actual_start if duration is None else duration, 2)

        suppressed_event = {
            "id": f"alert_evt_{len(self.all_alert_events) + 1}",
            "type": code,
            "category": category,
            "code": code,
            "message": message,
            "timestamp": round(session_elapsed_sec, 2),
            "start_time": actual_start,
            "end_time": actual_end,
            "duration": actual_duration,
            "visible": False,
            "status": "suppressed",
            "reason": reason,
            "detail": detail,
        }
        self.suppressed_alerts.append(suppressed_event)
        self.all_alert_events.append(suppressed_event)
        logger.info(
            "Alert SUPPRESSED [%s:%s] at elapsed=%.2fs (window: %.2f-%.2fs) | Reason: %s (%s) | Message: '%s'",
            category,
            code,
            session_elapsed_sec,
            actual_start,
            actual_end,
            reason,
            detail,
            message,
        )
        return suppressed_event

    def evaluate_alert(
        self,
        category: str,
        code: str,
        message: str,
        session_elapsed_sec: float,
        start_time: float | None = None,
        end_time: float | None = None,
        duration: float | None = None,
    ) -> Optional[dict]:
        """
        Evaluate if an alert can be dispatched to the user interface.
        In Mode A, suppresses real-time alerts and logs the event.
        In Mode B, enforces quota (<=3 / 5m) and cooldown (>=15s per type/category).
        All events (dispatched or suppressed) are recorded with type, start/end, visible status, and reason.
        """
        now = time.time()
        actual_end = round(session_elapsed_sec if end_time is None else end_time, 2)
        actual_start = round(actual_end - (duration or 0.0) if start_time is None else start_time, 2)
        actual_duration = round(actual_end - actual_start if duration is None else duration, 2)

        # Check 1: In Mode A, real-time alert is suppressed from UI display
        if self.mode == "A":
            self._record_suppression(
                category=category,
                code=code,
                message=message,
                session_elapsed_sec=session_elapsed_sec,
                reason="mode_a",
                detail="Chế độ A: Không hiển thị cảnh báo thời gian thực",
                start_time=actual_start,
                end_time=actual_end,
                duration=actual_duration,
            )
            return None

        # Clean up history older than alert_period_seconds (5 minutes)
        cutoff = now - settings.alert_period_seconds
        while self.alert_history and self.alert_history[0] < cutoff:
            self.alert_history.popleft()

        # Check 2: Quota check (max 3 alerts in 5 mins)
        if len(self.alert_history) >= settings.max_alerts_per_period:
            self._record_suppression(
                category=category,
                code=code,
                message=message,
                session_elapsed_sec=session_elapsed_sec,
                reason="quota_exceeded",
                detail=f"Đạt hạn mức tối đa {settings.max_alerts_per_period} cảnh báo trong {int(settings.alert_period_seconds / 60)} phút ({len(self.alert_history)}/{settings.max_alerts_per_period})",
                start_time=actual_start,
                end_time=actual_end,
                duration=actual_duration,
            )
            return None

        # Check 3: Cooldown check (>= 15 seconds per category)
        last_time_cat = self.last_alert_time_by_category.get(category, 0.0)
        cat_elapsed = now - last_time_cat
        if cat_elapsed < settings.cooldown_seconds:
            remaining = settings.cooldown_seconds - cat_elapsed
            self._record_suppression(
                category=category,
                code=code,
                message=message,
                session_elapsed_sec=session_elapsed_sec,
                reason="cooldown_active",
                detail=f"Thời gian hồi loại '{category}' chưa đủ ({cat_elapsed:.1f}s < {settings.cooldown_seconds}s, còn {remaining:.1f}s)",
                start_time=actual_start,
                end_time=actual_end,
                duration=actual_duration,
            )
            return None

        # Check 4: Cooldown check (>= 15 seconds per alert code)
        last_time_code = self.last_alert_time_by_code.get(code, 0.0)
        code_elapsed = now - last_time_code
        if code_elapsed < settings.cooldown_seconds:
            remaining = settings.cooldown_seconds - code_elapsed
            self._record_suppression(
                category=category,
                code=code,
                message=message,
                session_elapsed_sec=session_elapsed_sec,
                reason="cooldown_active",
                detail=f"Thời gian hồi mã '{code}' chưa đủ ({code_elapsed:.1f}s < {settings.cooldown_seconds}s, còn {remaining:.1f}s)",
                start_time=actual_start,
                end_time=actual_end,
                duration=actual_duration,
            )
            return None

        # Pass all checks -> Fire alert
        self.last_alert_time_by_category[category] = now
        self.last_alert_time_by_code[code] = now
        self.alert_history.append(now)
        self.total_alerts_dispatched += 1

        alert = AlertItem(
            category=category,
            code=code,
            message=message,
            timestamp=session_elapsed_sec,
            sound=settings.alert_sound_enabled,
            start_time=actual_start,
            end_time=actual_end,
            duration=actual_duration,
        )
        alert_dict = alert.to_dict()
        alert_dict["id"] = f"alert_evt_{len(self.all_alert_events) + 1}"
        self.dispatched_alerts.append(alert_dict)
        self.all_alert_events.append(alert_dict)

        logger.info(
            "Alert DISPATCHED [%s:%s] at elapsed=%.2fs (window: %.2f-%.2fs) | Active count in 5m: %d/%d | Sound: %s | Message: '%s'",
            category,
            code,
            session_elapsed_sec,
            actual_start,
            actual_end,
            len(self.alert_history),
            settings.max_alerts_per_period,
            alert.sound,
            message,
        )
        return alert_dict

        logger.info(
            "Alert DISPATCHED [%s:%s] at elapsed=%.2fs | Active count in 5m: %d/%d | Sound: %s | Message: '%s'",
            category,
            code,
            session_elapsed_sec,
            len(self.alert_history),
            settings.max_alerts_per_period,
            alert.sound,
            message,
        )
        return alert_dict
