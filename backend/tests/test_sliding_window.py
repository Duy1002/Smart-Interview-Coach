"""Unit tests for Sliding Window Head Deviation Alert & Sitting Position Calibration."""

import unittest
from app.services.session_manager import InterviewSession
from app.config import settings


class TestSlidingWindowAlert(unittest.TestCase):
    def test_single_deviated_frame_does_not_fire_alert(self):
        """Rule: A single frame deviation must NEVER trigger HEAD_DEVIATED alert."""
        session = InterviewSession(session_id="test_single_frame", mode="B")

        # Frame 1: Instant deviation, but duration is only 0.0s
        alert = session.record_vision_metric(
            is_deviated=True,
            yaw=35.0,
            pitch=10.0,
            face_detected=True,
            landmarks_reliable=True,
            timestamp=1.0,
        )

        self.assertIsNone(alert, "A single frame must not trigger HEAD_DEVIATED alert")
        self.assertEqual(session.total_vision_frames, 1)
        self.assertEqual(session.deviated_vision_frames, 1)
        self.assertEqual(len(session.timeline_events), 0)

    def test_short_deviation_under_5s_does_not_fire_alert(self):
        """Rule: Deviation lasting less than 5.0s out of 6.0s window does not trigger alert."""
        session = InterviewSession(session_id="test_short_dev", mode="B")

        # Feed 4 seconds of deviation (1 sample per second from t=1.0 to t=4.0)
        alerts = []
        for t in [1.0, 2.0, 3.0, 4.0]:
            alert = session.record_vision_metric(
                is_deviated=True,
                yaw=30.0,
                pitch=5.0,
                face_detected=True,
                landmarks_reliable=True,
                timestamp=t,
            )
            if alert:
                alerts.append(alert)

        self.assertEqual(len(alerts), 0, "Deviation of 3s (<5s) must not trigger alert")
        self.assertEqual(session.deviated_vision_frames, 4)

    def test_sustained_deviation_5s_triggers_alert(self):
        """Rule: Deviation lasting at least 5.0s out of 6.0s window triggers HEAD_DEVIATED alert."""
        session = InterviewSession(session_id="test_sustained_dev", mode="B")

        # Feed 6 seconds of deviation (t=1.0, 2.0, 3.0, 4.0, 5.0, 6.0)
        # At t=6.0, duration is 5.0s (6.0 - 1.0)
        alert_at_t6 = None
        for t in [1.0, 2.0, 3.0, 4.0, 5.0, 6.0]:
            alert = session.record_vision_metric(
                is_deviated=True,
                yaw=32.0,
                pitch=8.0,
                face_detected=True,
                landmarks_reliable=True,
                timestamp=t,
            )
            if alert:
                alert_at_t6 = alert

        self.assertIsNotNone(alert_at_t6, "Deviation of 5.0s must trigger HEAD_DEVIATED alert")
        self.assertEqual(alert_at_t6["category"], "vision")
        self.assertEqual(alert_at_t6["code"], "HEAD_DEVIATED")

    def test_intermittent_deviation_decay_in_window(self):
        """Rule: Looking back at camera reduces accumulated deviation below 5s/6s."""
        session = InterviewSession(session_id="test_intermittent", mode="B")

        # t=1.0: Deviated
        session.record_vision_metric(is_deviated=True, yaw=30.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=1.0)
        # t=2.0: Deviated (1s dev)
        session.record_vision_metric(is_deviated=True, yaw=30.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=2.0)
        # t=3.0: Returned to center
        session.record_vision_metric(is_deviated=False, yaw=0.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=3.0)
        # t=4.0: Centered
        session.record_vision_metric(is_deviated=False, yaw=0.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=4.0)
        # t=5.0: Deviated again (1s)
        alert = session.record_vision_metric(is_deviated=True, yaw=30.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=5.0)

        # Total dev in window [0, 5.0] is only ~2s < 5.0s -> NO alert
        self.assertIsNone(alert, "Intermittent glances back to center must prevent false alert")

    def test_face_lost_resets_sliding_window(self):
        """Rule: If face is lost, sliding window is cleared so resumption starts from zero."""
        session = InterviewSession(session_id="test_face_lost_reset", mode="B")

        # Deviated for 4 seconds (t=1 to t=4)
        for t in [1.0, 2.0, 3.0, 4.0]:
            session.record_vision_metric(is_deviated=True, yaw=30.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=t)

        # t=4.5: Face lost
        session.record_vision_metric(is_deviated=False, yaw=0.0, pitch=0.0, face_detected=False, landmarks_reliable=False, timestamp=4.5)

        # t=5.0: Face returns, deviated for 1 second (t=5 to t=6)
        session.record_vision_metric(is_deviated=True, yaw=30.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=5.0)
        alert = session.record_vision_metric(is_deviated=True, yaw=30.0, pitch=0.0, face_detected=True, landmarks_reliable=True, timestamp=6.0)

        # Total after reset is only 1.0s -> No alert
        self.assertIsNone(alert, "Losing face must reset sliding window duration")


class TestSittingPositionCalibrationAndThresholds(unittest.TestCase):
    """Test calibration offsets across 3 sitting positions & configurable thresholds."""

    @staticmethod
    def apply_calibration(raw_yaw: float, raw_pitch: float, neutral: dict[str, float]) -> tuple[float, float]:
        """Calculates delta head angle from calibrated neutral pose."""
        adj_yaw = raw_yaw - neutral.get("yaw", 0.0)
        adj_pitch = raw_pitch - neutral.get("pitch", 0.0)
        return adj_yaw, adj_pitch

    @staticmethod
    def is_deviated(adj_yaw: float, adj_pitch: float, yaw_thresh: float, pitch_thresh: float) -> bool:
        """Evaluates whether current adjusted angles exceed reference thresholds."""
        return abs(adj_yaw) >= yaw_thresh or abs(adj_pitch) >= pitch_thresh

    def test_position_1_center_standard(self):
        """Vị trí 1: Chính diện tiêu chuẩn (Center/Standard, offset = 0°, 0°)."""
        neutral = {"yaw": 0.0, "pitch": 0.0}
        yaw_thresh, pitch_thresh = 25.0, 20.0

        # Looking straight ahead at camera
        adj_yaw, adj_pitch = self.apply_calibration(0.0, 0.0, neutral)
        self.assertFalse(self.is_deviated(adj_yaw, adj_pitch, yaw_thresh, pitch_thresh))

        # Looking away (yaw = 30.0°)
        adj_yaw, adj_pitch = self.apply_calibration(30.0, 0.0, neutral)
        self.assertTrue(self.is_deviated(adj_yaw, adj_pitch, yaw_thresh, pitch_thresh))

    def test_position_2_angled_screen(self):
        """Vị trí 2: Đặt máy lệch góc / Màn hình phụ (Angled/Side screen, offset = -18°, 0°)."""
        # User is naturally sitting turned -18° to face the laptop
        neutral = {"yaw": -18.0, "pitch": 0.0}
        yaw_thresh, pitch_thresh = 25.0, 20.0

        # Looking at their screen (raw_yaw = -18.0°) -> adjusted should be 0.0° (NOT deviated)
        adj_yaw, adj_pitch = self.apply_calibration(-18.0, 0.0, neutral)
        self.assertAlmostEqual(adj_yaw, 0.0)
        self.assertFalse(self.is_deviated(adj_yaw, adj_pitch, yaw_thresh, pitch_thresh))

        # Turning away from screen towards the right (raw_yaw = 12.0°, delta = 30.0°) -> DEVIATED
        adj_yaw, adj_pitch = self.apply_calibration(12.0, 0.0, neutral)
        self.assertAlmostEqual(adj_yaw, 30.0)
        self.assertTrue(self.is_deviated(adj_yaw, adj_pitch, yaw_thresh, pitch_thresh))

    def test_position_3_low_camera_reclined(self):
        """Vị trí 3: Camera góc thấp / Ngồi tựa thư giãn (Low camera / Reclined, offset = 0°, -12°)."""
        neutral = {"yaw": 0.0, "pitch": -12.0}
        yaw_thresh, pitch_thresh = 25.0, 20.0

        # Looking naturally down at laptop screen (raw_pitch = -12.0°) -> adjusted is 0.0°
        adj_yaw, adj_pitch = self.apply_calibration(0.0, -12.0, neutral)
        self.assertAlmostEqual(adj_pitch, 0.0)
        self.assertFalse(self.is_deviated(adj_yaw, adj_pitch, yaw_thresh, pitch_thresh))

        # Looking down at notes on desk (raw_pitch = 10.0°, delta = 22.0° >= 20.0°) -> DEVIATED
        adj_yaw, adj_pitch = self.apply_calibration(0.0, 10.0, neutral)
        self.assertAlmostEqual(adj_pitch, 22.0)
        self.assertTrue(self.is_deviated(adj_yaw, adj_pitch, yaw_thresh, pitch_thresh))

    def test_configurable_reference_thresholds(self):
        """Rule: Thresholds are adjustable reference bounds (e.g. Strict vs Tolerant)."""
        adj_yaw, adj_pitch = 22.0, 16.0

        # Default reference threshold (25°, 20°): NOT deviated
        self.assertFalse(self.is_deviated(adj_yaw, adj_pitch, 25.0, 20.0))

        # Strict threshold (18°, 15°): DEVIATED
        self.assertTrue(self.is_deviated(adj_yaw, adj_pitch, 18.0, 15.0))

        # Tolerant / Relaxed threshold (30°, 25°): NOT deviated
        self.assertFalse(self.is_deviated(adj_yaw, adj_pitch, 30.0, 25.0))


if __name__ == "__main__":
    unittest.main()
