import unittest
from unittest.mock import patch
from app.services.session_manager import InterviewSession
from app.services.speech_metrics import SpeechMetricsCalculator


class RollingWpmTests(unittest.TestCase):
    def test_summary_includes_pauses_excludes_final_decode_wait(self):
        with patch('app.services.session_manager.time.time', return_value=1000) as clock:
            session = InterviewSession('summary', 'A')
            session.total_words_count = 20
            session.total_speaking_duration_sec = 10
            clock.return_value = 1015
            session.finish_capture()
            clock.return_value = 1020
            summary = session.generate_summary()
            self.assertEqual(summary['average_wpm'], 80)
            self.assertEqual(summary['total_duration_sec'], 15)
            self.assertEqual(summary['total_speaking_duration_sec'], 10)

    def setUp(self):
        # Preserve explicit coverage of the original 20-second configuration.
        self.window_patch = patch('app.services.session_manager.settings.wpm_window_sec', 20)
        self.window_patch.start()
        self.addCleanup(self.window_patch.stop)

    def test_seven_second_window_recovers_after_pause(self):
        with patch('app.services.session_manager.settings.wpm_window_sec', 7):
            session = InterviewSession('short-window', 'A')
            # 14 tokens spaced by 0.5s in (10, 17] -> 2 tokens expire per second after t=17
            tokens = [('w', 10.5 + 0.5 * i) for i in range(14)]
            session.replace_timed_segment('seg1', tokens, [(10, 17)])
            self.assertEqual(session.current_wpm(17)['wpm'], 120)
            self.assertEqual(session.current_wpm(18)['wpm'], 102.9)
            self.assertIsNone(session.current_wpm(24)['wpm'])

    def test_expires_without_new_transcript(self):
        with patch('app.services.session_manager.time.time', return_value=1000):
            session = InterviewSession('expiry', 'A')
            analysis = SpeechMetricsCalculator().analyze_segment('em hoc em lam', 4)
            session.record_speech_segment(analysis, [(0, 4)])
            self.assertEqual(session.current_wpm(23)['wpm'], 3)
            self.assertIsNone(session.current_wpm(24)['wpm'])

    def test_boundary_counts_only_overlapping_voiced_time(self):
        with patch('app.services.session_manager.time.time', return_value=1000):
            session = InterviewSession('boundary', 'A')
            # 20 tokens in (0, 10] (2 tokens/sec -> 10 tokens in (5, 10]) and 20 tokens in (15, 20]
            seg1_tokens = [('w', 0.5 + 0.5 * i) for i in range(20)]
            seg2_tokens = [('w', 15.25 + 0.25 * i) for i in range(20)]
            session.replace_timed_segment('seg1', seg1_tokens, [(0, 10)])
            session.replace_timed_segment('seg2', seg2_tokens, [(15, 20)])
            metric = session.current_wpm(25)
            self.assertEqual(metric['word_count'], 30)
            self.assertEqual(metric['speaking_duration_sec'], 10)
            self.assertEqual(metric['wpm'], 90)

    def test_pauses_reduce_rate_as_window_advances(self):
        with patch('app.services.session_manager.time.time', return_value=1000):
            session = InterviewSession('pause', 'A')
            tokens = [('w', 0.5 + 0.5 * i) for i in range(20)]
            session.replace_timed_segment('seg1', tokens, [(0, 10)])
            self.assertEqual([session.current_wpm(t)['wpm'] for t in (10, 15, 20, 21, 22, 25, 29)],
                             [120, 80, 60, 54, 48, 30, 6])
            self.assertIsNone(session.current_wpm(30)['wpm'])

    def test_late_stt_does_not_revive_expired_audio(self):
        with patch('app.services.session_manager.time.time', return_value=1000) as clock:
            session = InterviewSession('late', 'A')
            clock.return_value = 1030
            session.record_speech_segment(SpeechMetricsCalculator().analyze_segment('em hoc', 2), [(0, 2)])
            self.assertIsNone(session.current_wpm()['wpm'])

    def run_sequence(self, rates):
        calculator = SpeechMetricsCalculator()
        values = []
        with patch('app.services.session_manager.time.time', return_value=1000) as clock:
            session = InterviewSession('test', 'A')
            for index, words in enumerate(rates):
                clock.return_value = 1005 + index * 5
                result = session.record_speech_segment(calculator.analyze_segment(' '.join(['em'] * words), 5))
                values.append(result['segment']['wpm'])
        return values

    def test_steady(self):
        self.assertEqual(self.run_sequence([10] * 8), [120] * 8)

    def test_fast(self):
        self.assertEqual(self.run_sequence([20] * 8), [240] * 8)

    def test_acceleration_old_segments_expire(self):
        values = self.run_sequence([10] * 4 + [20] * 4)
        self.assertEqual(values, [120, 120, 120, 120, 150, 180, 210, 240])
