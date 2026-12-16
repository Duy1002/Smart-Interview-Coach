"""Unit tests for Sliding Window, Debounce, Quota Rate-Limiting, and Alert Event Recording.

Specific Thresholds Used & Verified:
- Vision Sliding Window Duration: 6.0 seconds (settings.deviation_window_sec)
- Vision Sustained Trigger Threshold: 5.0 seconds (settings.deviation_trigger_sec)
- Head Pose Deviation Thresholds: Yaw >= 25.0°, Pitch >= 20.0°
- Cooldown Between Alerts (same category/code): 15.0 seconds (settings.cooldown_seconds)
- Alert Quota: Maximum 3 alerts per 300.0 seconds (5 minutes) (settings.max_alerts_per_period)
- Unified Alert Event Record Schema:
    - type: Alert code string (e.g. "HEAD_DEVIATED", "WPM_TOO_FAST")
    - start_time: Float seconds (start of deviation or speech utterance)
    - end_time: Float seconds (end of window / evaluation moment)
    - duration: Float seconds (accumulated duration)
    - visible: Boolean (True = dispatched to UI, False = suppressed)
    - status: "visible" | "suppressed"
    - timestamp: Float seconds (session elapsed time)
    - reason: "dispatched" | "cooldown_active" | "quota_exceeded" | "mode_a"
"""

import time
import unittest
from unittest.mock import patch

from app.config import settings
from app.core.alert_engine import AlertEngine
from app.services.session_manager import InterviewSession
from app.services.speech_metrics import SpeechAnalysisResult


class TestSlidingWindowDebounceAndQuota(unittest.TestCase):
    def setUp(self):
        self._saved_settings = {
            "deviation_window_sec": settings.deviation_window_sec,
            "deviation_trigger_sec": settings.deviation_trigger_sec,
            "cooldown_seconds": settings.cooldown_seconds,
            "max_alerts_per_period": settings.max_alerts_per_period,
            "alert_period_seconds": settings.alert_period_seconds,
            "alert_sound_enabled": settings.alert_sound_enabled,
        }
        # Explicit thresholds tested
        self.deviation_window_sec = 6.0
        self.deviation_trigger_sec = 5.0
        self.cooldown_seconds = 15.0
        self.max_alerts_per_period = 3
        self.alert_period_seconds = 300.0

        settings.deviation_window_sec = self.deviation_window_sec
        settings.deviation_trigger_sec = self.deviation_trigger_sec
        settings.cooldown_seconds = self.cooldown_seconds
        settings.max_alerts_per_period = self.max_alerts_per_period
        settings.alert_period_seconds = self.alert_period_seconds
        settings.alert_sound_enabled = False

    def tearDown(self):
        for k, v in self._saved_settings.items():
            setattr(settings, k, v)

    def test_case_1_short_deviation_under_threshold_suppressed(self):
        """Case 1: Short deviation (<5.0s out of 6.0s window) does not trigger alert.
        Threshold: deviation_trigger_sec = 5.0s.
        Tested: 4 consecutive samples 1s apart (total span 3.0s < 5.0s).
        """
        session = InterviewSession(session_id="test_short_dev", mode="B")
        alerts = []
        for t in [1.0, 2.0, 3.0, 4.0]:
            alert = session.record_vision_metric(
                is_deviated=True,
                yaw=30.0,  # > 25.0° threshold
                pitch=5.0,
                face_detected=True,
                landmarks_reliable=True,
                timestamp=t,
            )
            if alert:
                alerts.append(alert)

        self.assertEqual(len(alerts), 0, "Ngưỡng 5.0s: Lệch 3.0s (< 5.0s) không được phát cảnh báo")
        self.assertEqual(session.total_vision_frames, 4)
        self.assertEqual(session.deviated_vision_frames, 4)
        self.assertEqual(len(session.timeline_events), 0)

    def test_case_2_sustained_deviation_5s_triggers_alert(self):
        """Case 2: Sustained deviation (>=5.0s in 6.0s window) triggers HEAD_DEVIATED alert.
        Threshold: deviation_trigger_sec = 5.0s, window = 6.0s.
        Tested: 6 consecutive samples (t=1.0s to t=6.0s -> 5.0s accumulated).
        """
        session = InterviewSession(session_id="test_sustained_dev", mode="B")
        alert_result = None
        for t in [1.0, 2.0, 3.0, 4.0, 5.0, 6.0]:
            res = session.record_vision_metric(
                is_deviated=True,
                yaw=32.0,  # Yaw threshold = 25.0°
                pitch=10.0,  # Pitch threshold = 20.0°
                face_detected=True,
                landmarks_reliable=True,
                timestamp=t,
            )
            if res:
                alert_result = res

        self.assertIsNotNone(alert_result, "Ngưỡng 5.0s: Lệch đủ 5.0s trong cửa sổ 6.0s phải kích hoạt cảnh báo")
        self.assertEqual(alert_result["type"], "HEAD_DEVIATED")
        self.assertEqual(alert_result["category"], "vision")
        self.assertTrue(alert_result["visible"])
        self.assertEqual(alert_result["status"], "visible")
        self.assertEqual(alert_result["reason"], "dispatched")
        self.assertAlmostEqual(alert_result["start_time"], 1.0, delta=0.1)
        self.assertAlmostEqual(alert_result["end_time"], 6.0, delta=0.1)
        self.assertAlmostEqual(alert_result["duration"], 5.0, delta=0.1)

    def test_case_3_intermittent_glance_back_debounce(self):
        """Case 3: Intermittent glance back (looking center) resets/decays accumulated deviation.
        Sliding window debounce ensures glancing back prevents false alarms.
        Threshold: 5.0s within 6.0s window.
        """
        session = InterviewSession(session_id="test_debounce", mode="B")

        # t=1.0: Deviated
        session.record_vision_metric(is_deviated=True, yaw=30.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=1.0)
        # t=2.0: Deviated (accumulated = 1.0s)
        session.record_vision_metric(is_deviated=True, yaw=30.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=2.0)
        # t=3.0: Look back at camera (centered) -> resets active deviation duration
        session.record_vision_metric(is_deviated=False, yaw=0.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=3.0)
        # t=4.0: Still centered
        session.record_vision_metric(is_deviated=False, yaw=0.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=4.0)
        # t=5.0: Deviated again (accumulated dev in [t-6.0, t] is only 1.0s)
        alert1 = session.record_vision_metric(is_deviated=True, yaw=30.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=5.0)
        # t=6.0: Deviated (accumulated dev in window is 2.0s < 5.0s)
        alert2 = session.record_vision_metric(is_deviated=True, yaw=30.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=6.0)

        self.assertIsNone(alert1)
        self.assertIsNone(alert2, "Xen kẽ nhìn lại camera phải làm tiêu hao thời gian lệch, không phát cảnh báo sai")

    def test_case_4_no_face_or_unreliable_landmarks_resets_window(self):
        """Case 4: No face detected or unreliable landmarks drops frame and resets sliding window.
        Gating threshold: face_detected == False or landmarks_reliable == False.
        """
        session = InterviewSession(session_id="test_no_face", mode="B")

        # Deviated for 4.0s (t=1.0 to t=4.0)
        for t in [1.0, 2.0, 3.0, 4.0]:
            session.record_vision_metric(is_deviated=True, yaw=35.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=t)

        self.assertEqual(session.deviated_vision_frames, 4)

        # t=4.5: Face lost (e.g. user leaned out of frame, light turned off)
        drop_res = session.record_vision_metric(
            is_deviated=False, yaw=0.0, pitch=0.0, face_detected=False, landmarks_reliable=False, timestamp=4.5
        )
        self.assertIsNone(drop_res)
        self.assertEqual(session.unmeasurable_vision_frames, 1)
        self.assertEqual(len(session.vision_window_history), 0, "Mất mặt phải xóa sạch lịch sử cửa sổ trượt")

        # t=5.0: Face returns, deviated for 1.0s (t=5.0 to t=6.0)
        session.record_vision_metric(is_deviated=True, yaw=35.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=5.0)
        alert = session.record_vision_metric(is_deviated=True, yaw=35.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=6.0)

        # Accumulated is only 1.0s after reset, so NO alert
        self.assertIsNone(alert, "Sau khi mất mặt, cửa sổ trượt phải đếm lại từ đầu, không cộng dồn thời gian trước đó")

    def test_case_5_quota_limit_exceeding_3_alerts_per_5_minutes(self):
        """Case 5: Quota limit > 3 alerts / 5 min (300s).
        Thresholds: max_alerts_per_period = 3, alert_period_seconds = 300.0s, cooldown = 15.0s.
        4th alert attempt within 5 minutes MUST be suppressed with reason 'quota_exceeded' and visible=False.
        """
        engine = AlertEngine(mode="B")
        base_time = 1000.0

        # Alert 1 at t=0.0s
        with patch("time.time", return_value=base_time):
            a1 = engine.evaluate_alert(
                category="speech",
                code="WPM_TOO_FAST",
                message="Nói nhanh lần 1",
                session_elapsed_sec=0.0,
                start_time=0.0,
                end_time=2.0,
                duration=2.0,
            )
            self.assertIsNotNone(a1)
            self.assertTrue(a1["visible"])
            self.assertEqual(a1["status"], "visible")
            self.assertEqual(a1["reason"], "dispatched")

        # Alert 2 at t=20.0s (> 15s cooldown)
        with patch("time.time", return_value=base_time + 20.0):
            a2 = engine.evaluate_alert(
                category="vision",
                code="HEAD_DEVIATED",
                message="Lệch đầu lần 2",
                session_elapsed_sec=20.0,
                start_time=15.0,
                end_time=20.0,
                duration=5.0,
            )
            self.assertIsNotNone(a2)
            self.assertTrue(a2["visible"])

        # Alert 3 at t=40.0s (> 15s cooldown)
        with patch("time.time", return_value=base_time + 40.0):
            a3 = engine.evaluate_alert(
                category="speech",
                code="WPM_TOO_SLOW",
                message="Nói chậm lần 3",
                session_elapsed_sec=40.0,
                start_time=37.0,
                end_time=40.0,
                duration=3.0,
            )
            self.assertIsNotNone(a3)
            self.assertEqual(engine.total_alerts_dispatched, 3)

        # Alert 4 at t=60.0s (> 15s cooldown, but 4th in 5 minutes) -> MUST BE SUPPRESSED BY QUOTA
        with patch("time.time", return_value=base_time + 60.0):
            a4 = engine.evaluate_alert(
                category="vision",
                code="HEAD_DEVIATED",
                message="Lệch đầu lần 4",
                session_elapsed_sec=60.0,
                start_time=55.0,
                end_time=60.0,
                duration=5.0,
            )
            self.assertIsNone(a4, "Cảnh báo thứ 4 trong vòng 5 phút phải bị chặn bởi hạn ngạch (quota)")

        # Verify suppressed event record
        self.assertEqual(len(engine.suppressed_alerts), 1)
        supp = engine.suppressed_alerts[0]
        self.assertEqual(supp["type"], "HEAD_DEVIATED")
        self.assertEqual(supp["category"], "vision")
        self.assertEqual(supp["visible"], False)
        self.assertEqual(supp["status"], "suppressed")
        self.assertEqual(supp["reason"], "quota_exceeded")
        self.assertEqual(supp["timestamp"], 60.0)
        self.assertEqual(supp["start_time"], 55.0)
        self.assertEqual(supp["end_time"], 60.0)
        self.assertEqual(supp["duration"], 5.0)
        self.assertIn("Đạt hạn mức tối đa 3 cảnh báo", supp["detail"])

        # Verify all_alert_events contains 4 total events (3 visible, 1 suppressed)
        self.assertEqual(len(engine.all_alert_events), 4)
        self.assertTrue(engine.all_alert_events[0]["visible"])
        self.assertTrue(engine.all_alert_events[1]["visible"])
        self.assertTrue(engine.all_alert_events[2]["visible"])
        self.assertFalse(engine.all_alert_events[3]["visible"])

    def test_case_6_cooldown_suppression_and_event_recording(self):
        """Case 6: Cooldown (< 15.0s between same type) suppresses alert and records full event.
        Threshold: cooldown_seconds = 15.0s.
        Event record criteria: type, start_time, end_time, visible/suppressed, timestamp, reason.
        """
        engine = AlertEngine(mode="B")
        base_time = 3000.0

        # Dispatched alert at t=10.0s
        with patch("time.time", return_value=base_time):
            a1 = engine.evaluate_alert(
                category="vision",
                code="HEAD_DEVIATED",
                message="Lệch đầu lần 1",
                session_elapsed_sec=10.0,
                start_time=5.0,
                end_time=10.0,
                duration=5.0,
            )
            self.assertIsNotNone(a1)
            self.assertEqual(a1["type"], "HEAD_DEVIATED")
            self.assertTrue(a1["visible"])
            self.assertEqual(a1["status"], "visible")
            self.assertEqual(a1["timestamp"], 10.0)
            self.assertEqual(a1["start_time"], 5.0)
            self.assertEqual(a1["end_time"], 10.0)

        # Attempt same alert after 6.0s (< 15.0s cooldown) at t=16.0s
        with patch("time.time", return_value=base_time + 6.0):
            a2 = engine.evaluate_alert(
                category="vision",
                code="HEAD_DEVIATED",
                message="Lệch đầu lần 2",
                session_elapsed_sec=16.0,
                start_time=11.0,
                end_time=16.0,
                duration=5.0,
            )
            self.assertIsNone(a2, "Cảnh báo sau 6s (<15s) phải bị chặn bởi cooldown")

        # Verify event records criteria
        self.assertEqual(len(engine.all_alert_events), 2)
        evt_disp = engine.all_alert_events[0]
        evt_supp = engine.all_alert_events[1]

        # 1. Dispatched event check
        self.assertEqual(evt_disp["type"], "HEAD_DEVIATED")
        self.assertEqual(evt_disp["start_time"], 5.0)
        self.assertEqual(evt_disp["end_time"], 10.0)
        self.assertEqual(evt_disp["visible"], True)
        self.assertEqual(evt_disp["status"], "visible")
        self.assertEqual(evt_disp["timestamp"], 10.0)
        self.assertEqual(evt_disp["reason"], "dispatched")

        # 2. Suppressed event check
        self.assertEqual(evt_supp["type"], "HEAD_DEVIATED")
        self.assertEqual(evt_supp["start_time"], 11.0)
        self.assertEqual(evt_supp["end_time"], 16.0)
        self.assertEqual(evt_supp["visible"], False)
        self.assertEqual(evt_supp["status"], "suppressed")
        self.assertEqual(evt_supp["timestamp"], 16.0)
        self.assertEqual(evt_supp["reason"], "cooldown_active")
        self.assertIn("Thời gian hồi", evt_supp["detail"])


if __name__ == "__main__":
    unittest.main()
