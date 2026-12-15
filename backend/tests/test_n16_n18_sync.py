import unittest
from unittest.mock import patch

from app.services.session_manager import InterviewSession
from app.services.speech_metrics import SpeechAnalysisResult


class TestN16N18SyncAndCompleteness(unittest.TestCase):
    def test_n16_delayed_stt_anchors_to_speech_start_time(self):
        """N16: Speech at 10s-12s delivered by STT at 16s anchors to 10s."""
        with patch("app.services.session_manager.time.time", return_value=1000.0):
            session = InterviewSession("n16-delay", "B")

        with patch("app.services.session_manager.time.time", return_value=1016.0):
            res = session.record_speech_segment(
                SpeechAnalysisResult(
                    transcript="tôi nói rất nhanh liên tục để kiểm tra đồng bộ",
                    words=["tôi", "nói", "rất", "nhanh", "liên", "tục", "để", "kiểm", "tra", "đồng", "bộ"],
                    word_count=11,
                    duration_sec=2.0,
                    wpm=330.0,
                    fillers_found=[],
                    is_too_fast=True,
                    is_too_slow=False,
                ),
                speech_spans=[(10.0, 12.0)],
                timed_segment_id="seg-late",
                processed_at_sec=16.0,
            )

        seg = res["segment"]
        self.assertEqual(seg["segment_id"], "seg-late")
        self.assertEqual(seg["speech_start_sec"], 10.0)
        self.assertEqual(seg["speech_end_sec"], 12.0)
        self.assertEqual(seg["processed_at_sec"], 16.0)
        self.assertEqual(seg["timestamp"], 10.0)

    def test_n16_out_of_order_transcripts_sorted_in_summary(self):
        """N16: Summary transcripts are sorted by speech_start_sec even if delivered out of order."""
        with patch("app.services.session_manager.time.time", return_value=2000.0):
            session = InterviewSession("n16-order", "A")

        with patch("app.services.session_manager.time.time", return_value=2020.0):
            session.record_speech_segment(
                SpeechAnalysisResult("đoạn hai", ["đoạn", "hai"], 2, 1.5, 80.0, [], False, False),
                speech_spans=[(14.0, 15.5)],
                timed_segment_id="seg-2",
            )
            session.record_speech_segment(
                SpeechAnalysisResult("đoạn một", ["đoạn", "một"], 2, 1.5, 80.0, [], False, False),
                speech_spans=[(4.0, 5.5)],
                timed_segment_id="seg-1",
            )

        summary = session.generate_summary()
        self.assertEqual([t["segment_id"] for t in summary["transcripts"]], ["seg-1", "seg-2"])

    def test_n18_completeness_distinguishes_unmeasured_from_zero(self):
        """N18: Missing camera/speech yields None metrics and accurate data_completeness."""
        with patch("app.services.session_manager.time.time", return_value=3000.0):
            session = InterviewSession("n18-empty", "A")

        with patch("app.services.session_manager.time.time", return_value=3010.0):
            session.record_stt_failure("seg-fail", 2.0, 5.0, "TimeoutError")
            summary = session.generate_summary()

        self.assertIsNone(summary["gaze_contact_percentage"])
        self.assertIsNone(summary["average_wpm"])
        self.assertIsNone(summary["fillers"]["ratio_pct"])
        comp = summary["data_completeness"]
        self.assertFalse(comp["has_speech"])
        self.assertFalse(comp["has_vision"])
        self.assertEqual(comp["stt_failed_count"], 1)
        self.assertTrue(comp["is_partial"])


if __name__ == "__main__":
    unittest.main()
