"""Unit tests for Vision Gating (no face / poor lighting / unreliable landmarks)."""

import unittest
from app.services.session_manager import InterviewSession


class TestVisionGating(unittest.TestCase):
    def test_gated_when_face_not_detected(self):
        """Rule: Do not infer pose deviation or trigger alerts when face is not detected."""
        session = InterviewSession(session_id="test_sess_gating", mode="B")

        alert = session.record_vision_metric(
            is_deviated=True,
            yaw=35.0,
            pitch=10.0,
            face_detected=False,
            landmarks_reliable=False,
        )

        self.assertIsNone(alert)
        self.assertEqual(session.total_vision_frames, 0)
        self.assertEqual(session.unmeasurable_vision_frames, 1)
        self.assertEqual(session.deviated_vision_frames, 0)
        self.assertFalse(session.is_currently_deviated)
        self.assertEqual(len(session.timeline_events), 0)

    def test_gated_when_landmarks_unreliable_even_if_detected(self):
        """Rule: Do not infer deviation or alert when lighting is poor or landmarks are unreliable."""
        session = InterviewSession(session_id="test_sess_unreliable", mode="B")

        # Client detected a blurry/noisy face in poor light, but flagged landmarks_reliable=False
        alert = session.record_vision_metric(
            is_deviated=True,
            yaw=40.0,
            pitch=-25.0,
            face_detected=True,
            landmarks_reliable=False,
        )

        self.assertIsNone(alert)
        self.assertEqual(session.total_vision_frames, 0)
        self.assertEqual(session.unmeasurable_vision_frames, 1)
        self.assertEqual(session.deviated_vision_frames, 0)
        self.assertEqual(len(session.timeline_events), 0)

    def test_alert_fires_only_when_reliable_and_deviated(self):
        """Rule: Infer deviation and evaluate alert only when landmarks are reliable and duration >= 3s."""
        session = InterviewSession(session_id="test_sess_reliable", mode="B")

        alert = None
        for t in range(6):
            res = session.record_vision_metric(
                is_deviated=True, yaw=30.0, pitch=15.0,
                face_detected=True, landmarks_reliable=True,
                deviation_seconds=999.0, timestamp=float(t),
            )
            if res:
                alert = res

        self.assertIsNotNone(alert)
        self.assertEqual(alert["category"], "vision")
        self.assertEqual(alert["code"], "HEAD_DEVIATED")
        self.assertEqual(session.total_vision_frames, 6)
        self.assertEqual(session.deviated_vision_frames, 6)
        self.assertEqual(session.unmeasurable_vision_frames, 0)
        self.assertTrue(session.is_currently_deviated)

    def test_interrupted_deviation_resets_when_face_lost(self):
        """Rule: When face is lost mid-deviation, ongoing deviation tracking is halted."""
        session = InterviewSession(session_id="test_sess_interrupt", mode="B")

        # Frame 1: Reliable deviation
        session.record_vision_metric(
            is_deviated=True,
            yaw=30.0,
            pitch=5.0,
            face_detected=True,
            landmarks_reliable=True,
        )
        self.assertTrue(session.is_currently_deviated)

        # Frame 2: Face lost (e.g. candidate walked away or light turned off)
        session.record_vision_metric(
            is_deviated=True,
            yaw=30.0,
            pitch=5.0,
            face_detected=False,
            landmarks_reliable=False,
        )
        self.assertFalse(session.is_currently_deviated)
        self.assertEqual(session.unmeasurable_vision_frames, 1)

    def test_summary_gaze_calculation_ignores_unmeasurable_frames(self):
        """Rule: Unmeasurable frames do not artificially penalize gaze contact percentage."""
        session = InterviewSession(session_id="test_sess_summary", mode="B")

        # 5 valid frames: non-deviated
        for t in range(5):
            session.record_vision_metric(
                is_deviated=False,
                timestamp=float(t),
                yaw=2.0,
                pitch=1.0,
                face_detected=True,
                landmarks_reliable=True,
            )

        # 10 unmeasurable frames (lost face / dark)
        for t in range(5, 15):
            session.record_vision_metric(
                is_deviated=False,
                timestamp=float(t),
                yaw=0.0,
                pitch=0.0,
                face_detected=False,
                landmarks_reliable=False,
            )

        summary = session.generate_summary()
        # Contact ratio should be 100.0% of the measurable frames (5 valid, 0 deviated)
        self.assertEqual(summary["gaze_contact_percentage"], 100.0)


if __name__ == "__main__":
    unittest.main()
