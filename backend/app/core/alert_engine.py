"""Alert Engine: Sliding window, Cooldown, and Quota Rate Limiting.

Enforces HCI design rules from project specification:
- Cooldown >= 15 seconds between alerts of the same category.
- Maximum 3 real-time alerts per 5 minutes.
- Support Mode A (report only) vs Mode B (real-time feedback + report).
"""

from __future__ import annotations

import time
from collections import deque
from typing import Optional

from app.config import settings


class AlertItem:
    def __init__(self, category: str, code: str, message: str, timestamp: float):
        self.category = category  # "vision" or "speech"
        self.code = code
        self.message = message
        self.timestamp = timestamp

    def to_dict(self) -> dict:
        return {
            "category": self.category,
            "code": self.code,
            "message": self.message,
            "timestamp": round(self.timestamp, 2),
        }


class AlertEngine:
    def __init__(self, mode: str = "B"):
        self.mode = mode.upper()  # "A" or "B"
        self.last_alert_time_by_code: dict[str, float] = {}
        self.alert_history = deque()  # stores timestamp of dispatched alerts in 5 min
        self.total_alerts_dispatched = 0

    def evaluate_alert(
        self,
        category: str,
        code: str,
        message: str,
        session_elapsed_sec: float,
    ) -> Optional[dict]:
        """
        Evaluate if an alert can be dispatched to the user interface.
        Always logs the event internally. In Mode B, checks cooldown and quota.
        """
        now = time.time()
        
        # In Mode A, real-time alert is suppressed from UI display
        if self.mode == "A":
            return None

        # Clean up history older than alert_period_seconds (5 minutes)
        cutoff = now - settings.alert_period_seconds
        while self.alert_history and self.alert_history[0] < cutoff:
            self.alert_history.popleft()

        # Check 1: Quota check (max 3 alerts in 5 mins)
        if len(self.alert_history) >= settings.max_alerts_per_period:
            return None

        # Check 2: Cooldown check (>= 15 seconds for same alert code)
        last_time = self.last_alert_time_by_code.get(code, 0.0)
        if (now - last_time) < settings.cooldown_seconds:
            return None

        # Pass all checks -> Fire alert
        self.last_alert_time_by_code[code] = now
        self.alert_history.append(now)
        self.total_alerts_dispatched += 1

        alert = AlertItem(
            category=category,
            code=code,
            message=message,
            timestamp=session_elapsed_sec,
        )
        return alert.to_dict()
