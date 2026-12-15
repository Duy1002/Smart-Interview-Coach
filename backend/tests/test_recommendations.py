"""Unit tests for Session Recommendations: Minimum Content Gate & Objective Hesitation Control."""

import unittest
from app.services.session_manager import InterviewSession
from app.services.speech_metrics import SpeechAnalysisResult


class TestSessionRecommendations(unittest.TestCase):
    def test_short_speech_with_only_fillers_does_not_praise_coherence(self):
        """Rule: Saying only a few words ('ừm, à') must NOT produce praise like 'mạch lạc' or 'tốc độ rất tốt'."""
        session = InterviewSession(session_id="test_short_fillers", mode="B")

        # Candidate only said 'ừm à' (2 words, 2 fillers, duration 1.5s)
        session.record_speech_segment(SpeechAnalysisResult(
            transcript="ừm à",
            words=["ừm", "à"],
            word_count=2,
            duration_sec=1.5,
            wpm=80.0,
            fillers_found=["ừm", "à"],
            is_too_fast=False,
            is_too_slow=False,
        ))

        summary = session.generate_summary()
        recs = summary["recommendations"]

        # Must NOT claim 'mạch lạc'
        for rec in recs:
            self.assertNotIn("mạch lạc", rec.lower())
            self.assertNotIn("rất tốt và ổn định", rec)

        # Must include the minimum content warning
        has_min_warning = any("chưa ghi nhận đủ nội dung câu trả lời" in rec.lower() for rec in recs)
        self.assertTrue(has_min_warning, "Must warn that speech content was too short for evaluation")

    def test_zero_words_reported_truthfully(self):
        """Rule: Zero words spoken must report no audio recorded, not praise."""
        session = InterviewSession(session_id="test_zero_speech", mode="B")

        summary = session.generate_summary()
        recs = summary["recommendations"]

        has_no_audio = any("chưa ghi nhận được âm thanh" in rec.lower() for rec in recs)
        self.assertTrue(has_no_audio, "Must indicate that no speech audio was detected")
        for rec in recs:
            self.assertNotIn("mạch lạc", rec.lower())

    def test_adequate_speech_with_high_filler_ratio(self):
        """Rule: Adequate speech (>= 15 words) with >= 10% fillers flags high filler ratio."""
        session = InterviewSession(session_id="test_high_filler_ratio", mode="B")

        # 20 words, 4 fillers ('ừm', 'à', 'ừm', 'thì là') -> 20% filler ratio
        fillers = ["ừm", "à", "ừm", "thì là"]
        words = ["tôi", "ừm", "nghĩ", "rằng", "dự", "án", "này", "à", "rất", "thú", "vị", "ừm", "và", "thì là", "có", "nhiều", "tiềm", "năng", "lớn", "ạ"]
        session.record_speech_segment(SpeechAnalysisResult(
            transcript=" ".join(words),
            words=words,
            word_count=len(words),
            duration_sec=10.0,
            wpm=120.0,
            fillers_found=fillers,
            is_too_fast=False,
            is_too_slow=False,
        ))

        summary = session.generate_summary()
        recs = summary["recommendations"]

        has_high_filler_flag = any("tỉ lệ từ đệm ngập ngừng khá cao" in rec.lower() for rec in recs)
        self.assertTrue(has_high_filler_flag, "Should warn about high filler percentage")
        for rec in recs:
            self.assertNotIn("mạch lạc", rec.lower())

    def test_adequate_speech_with_clean_delivery_objective_remark(self):
        """Rule: Adequate speech with clean delivery remarks 'kiểm soát tốt từ đệm', never claiming 'mạch lạc'."""
        session = InterviewSession(session_id="test_clean_speech", mode="B")

        # 25 words, 0 fillers, 12s -> clean delivery
        words = "tôi xin giới thiệu bản thân tôi tốt nghiệp đại học chuyên ngành công nghệ thông tin và có hai năm kinh nghiệm phát triển phần mềm".split()
        session.record_speech_segment(SpeechAnalysisResult(
            transcript=" ".join(words),
            words=words,
            word_count=len(words),
            duration_sec=12.0,
            wpm=125.0,
            fillers_found=[],
            is_too_fast=False,
            is_too_slow=False,
        ))

        summary = session.generate_summary()
        recs = summary["recommendations"]

        has_filler_control = any("mức độ dùng từ đệm được kiểm soát tốt" in rec.lower() for rec in recs)
        self.assertTrue(has_filler_control, "Should acknowledge good control of hesitation fillers")
        for rec in recs:
            self.assertNotIn("mạch lạc", rec.lower())


if __name__ == "__main__":
    unittest.main()
