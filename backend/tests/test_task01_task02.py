"""Regression tests for TASK-01 (session lifecycle & health) and TASK-02 (config validation & cleanup)."""

import time
import unittest
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import app
from app.services.session_manager import InterviewSession
from app.services.speech_metrics import SpeechAnalysisResult


class TestTask01SessionLifecycleAndRoutes(unittest.TestCase):
    def test_duplicate_start_session_preserves_original_session_id(self):
        """B2: A second start_session must return SESSION_ALREADY_STARTED without overwriting session_id."""
        with TestClient(app).websocket_connect("/ws/session") as ws:
            now_ms = int(time.time() * 1000)
            ws.send_json({
                "type": "start_session",
                "session_id": "sess-original",
                "timestamp_ms": now_ms,
                "data": {"mode": "A"},
            })
            started = ws.receive_json()
            self.assertEqual(started["type"], "session_started")
            self.assertEqual(started["session_id"], "sess-original")

            # Attempt duplicate start_session with a hijacked session_id
            ws.send_json({
                "type": "start_session",
                "session_id": "sess-hijack",
                "timestamp_ms": now_ms + 100,
                "data": {"mode": "B"},
            })
            err = ws.receive_json()
            self.assertEqual(err["type"], "error")
            self.assertEqual(err["data"]["code"], "SESSION_ALREADY_STARTED")
            self.assertEqual(err["session_id"], "sess-original")

            # Subsequent messages using the original session_id must still be accepted
            ws.send_json({
                "type": "stop_session",
                "session_id": "sess-original",
                "timestamp_ms": now_ms + 200,
                "data": {},
            })
            while True:
                msg = ws.receive_json()
                if msg["type"] == "session_summary":
                    self.assertEqual(msg["session_id"], "sess-original")
                    self.assertEqual(msg["data"]["session_id"], "sess-original")
                    break

    def test_generate_summary_is_idempotent_on_timeline_events(self):
        """B10: Calling generate_summary() multiple times must not duplicate suppressed alert events."""
        session = InterviewSession("sess-idempotent", mode="A")
        session.record_speech_segment(
            SpeechAnalysisResult(
                transcript=" ".join(["nhanh"] * 12),
                words=["nhanh"] * 12,
                word_count=12,
                duration_sec=2.0,
                wpm=360.0,
                fillers_found=[],
            ),
            speech_spans=[(0.0, 2.0)],
            processed_at_sec=2.0,
        )
        self.assertEqual(len(session.alert_engine.suppressed_alerts), 1)
        summary1 = session.generate_summary()
        summary2 = session.generate_summary()
        suppressed1 = [e for e in summary1["timeline_events"] if e["type"] == "alert_suppressed"]
        suppressed2 = [e for e in summary2["timeline_events"] if e["type"] == "alert_suppressed"]
        self.assertEqual(len(suppressed1), 1)
        self.assertEqual(len(suppressed2), 1)
        self.assertEqual(len(summary1["timeline_events"]), len(summary2["timeline_events"]))

    def test_health_reports_degraded_when_stt_or_vad_unavailable(self):
        """B11a: /health must report degraded status when upstream STT or local VAD fails."""
        client = TestClient(app)
        with patch("app.api.routes.stt_client.check_health", new_callable=AsyncMock) as mock_stt:
            mock_stt.return_value = {"status": "ok"}
            resp_ok = client.get("/health")
            self.assertEqual(resp_ok.status_code, 200)
            self.assertEqual(resp_ok.json()["status"], "ok")

            mock_stt.return_value = {"status": "unreachable", "error": "connection refused"}
            resp_deg = client.get("/health")
            self.assertEqual(resp_deg.status_code, 200)
            self.assertEqual(resp_deg.json()["status"], "degraded")

    def test_questions_endpoint_normalizes_unknown_scenario_label(self):
        """B11b: /api/questions must report the resolved scenario ID instead of echoing an unknown ID."""
        client = TestClient(app)
        resp_default = client.get("/api/questions")
        self.assertEqual(resp_default.status_code, 200)
        self.assertEqual(resp_default.json()["scenario"], "ai_intern")

        resp_unknown = client.get("/api/questions?scenario=unknown_role")
        self.assertEqual(resp_unknown.status_code, 200)
        self.assertEqual(resp_unknown.json()["scenario"], "ai_intern")

        resp_hr = client.get("/api/questions?scenario=general_hr")
        self.assertEqual(resp_hr.status_code, 200)
        self.assertEqual(resp_hr.json()["scenario"], "general_hr")


class TestTask02SettingsValidation(unittest.TestCase):
    def test_default_settings_are_valid(self):
        cfg = Settings.from_env(env={})
        self.assertEqual(cfg.audio_sample_rate, 16000)
        self.assertEqual(cfg.vad_speech_start_chunks, 1)
        self.assertFalse(hasattr(cfg, "gemini_api_key"))
        self.assertFalse(hasattr(cfg, "vad_silence_threshold_rms"))
        self.assertFalse(hasattr(cfg, "min_speech_duration_sec"))

    def test_invalid_wpm_threshold_ordering_raises(self):
        with self.assertRaises(ValueError):
            Settings.from_env(env={"WPM_SLOW_THRESHOLD": "130", "TARGET_WPM_MIN": "110"})
        with self.assertRaises(ValueError):
            Settings.from_env(env={"TARGET_WPM_MAX": "190", "WPM_FAST_THRESHOLD": "180"})

    def test_invalid_deviation_trigger_exceeding_window_raises(self):
        with self.assertRaises(ValueError):
            Settings.from_env(env={"DEVIATION_WINDOW_SEC": "5.0", "DEVIATION_TRIGGER_SEC": "6.0"})


if __name__ == "__main__":
    unittest.main()
