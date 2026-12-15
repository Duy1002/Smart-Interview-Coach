import struct
import unittest
from app.services.audio_vad import UtteranceAccumulator
from app.services.speech_metrics import SpeechMetricsCalculator


class AudioMetricsTests(unittest.TestCase):
    tone = struct.pack('<2048h', *([2000, -2000] * 1024))
    silence = bytes(4096)

    def test_silence_and_short_noise_never_emit(self):
        for burst in (0, 1, 2):
            vad = UtteranceAccumulator()
            for pcm in [self.tone] * burst + [self.silence] * 50:
                self.assertIsNone(vad.push_chunk(pcm))
            self.assertIsNone(vad.flush())

    def test_duration_excludes_pauses_and_ignores_delivery_speed(self):
        vad = UtteranceAccumulator()
        results = []
        for pcm in [self.tone] * 4 + [self.silence] * 3 + [self.tone] * 4 + [self.silence] * 6:
            result = vad.push_chunk(pcm)
            if result:
                results.append(result)
        self.assertEqual(len(results), 1)
        self.assertAlmostEqual(results[0][1], 1.024)
        self.assertIsNone(vad.flush())

    def test_flush_rejects_short_burst_and_resets(self):
        vad = UtteranceAccumulator()
        for _ in range(2):
            vad.push_chunk(self.tone)
        self.assertIsNone(vad.flush())
        for _ in range(8):
            vad.push_chunk(self.tone)
        self.assertAlmostEqual(vad.flush()[1], 1.024)
        self.assertIsNone(vad.flush())

    def test_phrase_boundaries_and_whitespace(self):
        calculator = SpeechMetricsCalculator(fillers=['thì là'])
        self.assertEqual(calculator.analyze_segment('thì làm', 2).fillers_found, [])
        self.assertEqual(calculator.analyze_segment('thì   là, thì là', 2).fillers_found, ['thì là', 'thì là'])


if __name__ == '__main__':
    unittest.main()
