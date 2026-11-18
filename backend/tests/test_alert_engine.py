"""Unit tests for AlertEngine and HCI Week 6 unified alert rules."""

import time
import unittest
from unittest.mock import patch

from app.config import settings
from app.core.alert_engine import AlertEngine
from app.services.session_manager import InterviewSession
from app.services.speech_metrics import SpeechAnalysisResult


class TestAlertEngine(unittest.TestCase):
    def setUp(self):
        # Reset settings to default values for tests
        settings.cooldown_seconds = 15.0
        settings.max_alerts_per_period = 3
        settings.alert_period_seconds = 300.0
        settings.alert_sound_enabled = False

    def test_default_sound_disabled(self):
        """Rule: Alerts must not play sound by default (visual-only)."""
        engine = AlertEngine(mode="B")
        alert = engine.evaluate_alert(
            category="speech",
            code="WPM_TOO_FAST",
            message="Nói nhanh",
            session_elapsed_sec=5.0,
        )
        self.assertIsNotNone(alert)
        self.assertFalse(alert["sound"])
        self.assertEqual(alert["category"], "speech")
        self.assertEqual(alert["code"], "WPM_TOO_FAST")

    def test_cooldown_same_category_enforced(self):
        """Rule: Cooldown >= 15s between alerts of the same category."""
        engine = AlertEngine(mode="B")
        base_time = 1000.0

        with patch("time.time", return_value=base_time):
            # 1. First speech alert fires
            alert1 = engine.evaluate_alert(
                category="speech",
                code="WPM_TOO_FAST",
                message="Nói quá nhanh",
                session_elapsed_sec=0.0,
            )
            self.assertIsNotNone(alert1)
            self.assertEqual(engine.total_alerts_dispatched, 1)

        with patch("time.time", return_value=base_time + 5.0):
            # 2. Second speech alert (different code: FILLER_BURST) after 5s (<15s) is SUPPRESSED
            alert2 = engine.evaluate_alert(
                category="speech",
                code="FILLER_BURST",
                message="Nhiều từ đệm",
                session_elapsed_sec=5.0,
            )
            self.assertIsNone(alert2)
            self.assertEqual(len(engine.suppressed_alerts), 1)
            self.assertEqual(engine.suppressed_alerts[0]["reason"], "cooldown_active")
            self.assertIn("speech", engine.suppressed_alerts[0]["detail"])

        with patch("time.time", return_value=base_time + 7.0):
            # 3. Vision alert (category: vision) after 7s FIRES because vision category cooldown has not fired
            alert3 = engine.evaluate_alert(
                category="vision",
                code="HEAD_DEVIATED",
                message="Lệch đầu",
                session_elapsed_sec=7.0,
            )
            self.assertIsNotNone(alert3)
            self.assertEqual(engine.total_alerts_dispatched, 2)

        with patch("time.time", return_value=base_time + 10.0):
            # 4. Vision alert again at 10s (<15s from alert3 at 7s) is SUPPRESSED
            alert4 = engine.evaluate_alert(
                category="vision",
                code="HEAD_DEVIATED",
                message="Lệch đầu tiếp",
                session_elapsed_sec=10.0,
            )
            self.assertIsNone(alert4)
            self.assertEqual(len(engine.suppressed_alerts), 2)
            self.assertEqual(engine.suppressed_alerts[1]["reason"], "cooldown_active")

        with patch("time.time", return_value=base_time + 16.0):
            # 5. Speech alert at 16s (>= 15s since alert1 at 0s) FIRES
            alert5 = engine.evaluate_alert(
                category="speech",
                code="WPM_TOO_SLOW",
                message="Nói chậm",
                session_elapsed_sec=16.0,
            )
            self.assertIsNotNone(alert5)
            self.assertEqual(engine.total_alerts_dispatched, 3)

    def test_quota_limit_3_alerts_per_5_minutes(self):
        """Rule: Maximum 3 real-time alerts per 5 minutes (300s)."""
        engine = AlertEngine(mode="B")
        base_time = 2000.0

        # Dispatch 3 alerts separated by 16 seconds each
        with patch("time.time", return_value=base_time):
            a1 = engine.evaluate_alert("speech", "WPM_TOO_FAST", "msg1", 0.0)
            self.assertIsNotNone(a1)

        with patch("time.time", return_value=base_time + 16.0):
            a2 = engine.evaluate_alert("vision", "HEAD_DEVIATED", "msg2", 16.0)
            self.assertIsNotNone(a2)

        with patch("time.time", return_value=base_time + 32.0):
            a3 = engine.evaluate_alert("speech", "WPM_TOO_SLOW", "msg3", 32.0)
            self.assertIsNotNone(a3)

        self.assertEqual(engine.total_alerts_dispatched, 3)

        # 4th alert at t=48.0s (even though cooldown of 16s passed) MUST be SUPPRESSED by quota
        with patch("time.time", return_value=base_time + 48.0):
            a4 = engine.evaluate_alert("vision", "HEAD_DEVIATED", "msg4", 48.0)
            self.assertIsNone(a4)
            self.assertEqual(len(engine.suppressed_alerts), 1)
            self.assertEqual(engine.suppressed_alerts[0]["reason"], "quota_exceeded")
            self.assertIn("hạn mức tối đa 3", engine.suppressed_alerts[0]["detail"])

        # Advance past 300s (alert 1 at t=0 expires from the 5-min sliding window)
        with patch("time.time", return_value=base_time + 301.0):
            a5 = engine.evaluate_alert("speech", "WPM_TOO_FAST", "msg5", 301.0)
            self.assertIsNotNone(a5)
            self.assertEqual(engine.total_alerts_dispatched, 4)

    def test_mode_a_suppresses_all_alerts_and_logs(self):
        """Rule: Mode A suppresses real-time feedback but logs every suppressed event."""
        engine = AlertEngine(mode="A")

        alert = engine.evaluate_alert(
            category="speech",
            code="WPM_TOO_FAST",
            message="Nói nhanh",
            session_elapsed_sec=12.0,
        )
        self.assertIsNone(alert)
        self.assertEqual(engine.total_alerts_dispatched, 0)
        self.assertEqual(len(engine.suppressed_alerts), 1)
        self.assertEqual(engine.suppressed_alerts[0]["reason"], "mode_a")
        self.assertEqual(engine.suppressed_alerts[0]["timestamp"], 12.0)

    def test_session_manager_summary_includes_alerts_and_timeline(self):
        """Integration: InterviewSession records suppressed alerts in summary and timeline."""
        base_time = 5000.0
        with patch("time.time", return_value=base_time):
            session = InterviewSession(session_id="test_sess", mode="B")

        # Simulate 1 fired alert at t=2.0s (10 words in 2s = 300 WPM)
        with patch("time.time", return_value=base_time + 2.0):
            res1 = session.record_speech_segment(
                SpeechAnalysisResult(
                    transcript="tôi nói quá nhanh rất nhiều từ trong một phút",
                    words=["tôi", "nói", "quá", "nhanh", "rất", "nhiều", "từ", "trong", "một", "phút"],
                    word_count=10,
                    duration_sec=2.0,
                    wpm=300.0,
                    fillers_found=[],
                    is_too_fast=True,
                    is_too_slow=False,
                )
            )
            self.assertIsNotNone(res1["alert"])

        # Immediately simulate another fast segment after 3 seconds (t=5.0s) -> suppressed
        with patch("time.time", return_value=base_time + 5.0):
            res2 = session.record_speech_segment(
                SpeechAnalysisResult(
                    transcript="tôi vẫn tiếp tục nói nhanh liên tục",
                    words=["tôi", "vẫn", "tiếp", "tục", "nói", "nhanh", "liên", "tục"],
                    word_count=8,
                    duration_sec=1.5,
                    wpm=320.0,
                    fillers_found=[],
                    is_too_fast=True,
                    is_too_slow=False,
                )
            )
            self.assertIsNone(res2["alert"])

        summary = session.generate_summary()
        self.assertIn("alerts_summary", summary)
        alerts_sum = summary["alerts_summary"]
        self.assertEqual(alerts_sum["total_dispatched"], 1)
        self.assertEqual(alerts_sum["total_suppressed"], 1)
        self.assertEqual(len(alerts_sum["suppressed"]), 1)
        self.assertEqual(alerts_sum["suppressed"][0]["reason"], "cooldown_active")

        # Check timeline_events contains alert_suppressed entry
        suppressed_timeline = [
            e for e in summary["timeline_events"] if e["type"] == "alert_suppressed"
        ]
        self.assertEqual(len(suppressed_timeline), 1)


if __name__ == "__main__":
    unittest.main()
