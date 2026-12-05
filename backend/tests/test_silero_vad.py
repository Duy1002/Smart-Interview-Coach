import io
import unittest
import wave
import time
from unittest.mock import AsyncMock, patch
import numpy as np
from app.config import settings
from app.services.silero import SileroVad
from app.services.audio_vad import UtteranceAccumulator


class SileroIntegrationTests(unittest.TestCase):
    def test_missing_vad_reports_error_instead_of_energy_fallback(self):
        from fastapi.testclient import TestClient
        from app.main import app
        with patch('app.api.websocket.SileroVad', side_effect=RuntimeError('test unavailable')):
            with TestClient(app).websocket_connect('/ws/session') as ws:
                message = ws.receive_json()
                self.assertEqual(message['type'], 'error')
                self.assertEqual(message['data']['code'], 'VAD_UNAVAILABLE')

    def test_websocket_noise_never_calls_stt(self):
        from fastapi.testclient import TestClient
        from app.main import app
        tone = (.03 * np.sin(2 * np.pi * 100 * np.arange(48000) / 16000) * 32767).astype('<i2').tobytes()
        with patch('app.api.websocket.stt_client.transcribe_details', new_callable=AsyncMock) as stt:
            with TestClient(app).websocket_connect('/ws/session') as ws:
                def send(kind, data):
                    ws.send_json({'type': kind, 'session_id': 'noise-test', 'timestamp_ms': int(time.time() * 1000), 'data': data})
                send('start_session', {'mode': 'A'})
                self.assertEqual(ws.receive_json()['type'], 'session_started')
                for offset in range(0, len(tone), 4096):
                    chunk = tone[offset:offset + 4096]
                    send('audio_chunk', {'encoding': 'pcm_s16le', 'sample_rate_hz': 16000, 'channels': 1, 'byte_length': len(chunk)})
                    ws.send_bytes(chunk)
                send('stop_session', {})
                while True:
                    message = ws.receive_json()
                    if message['type'] == 'session_summary':
                        self.assertEqual(message['data']['transcripts'], [])
                        break
            stt.assert_not_awaited()

    def test_noise_rejected_by_real_model(self):
        rng = np.random.default_rng(42)
        time = np.arange(48000) / 16000
        cases = [np.zeros(48000), .03 * np.sin(2 * np.pi * 100 * time),
                 rng.normal(0, .003, 48000), rng.normal(0, .03, 48000)]
        for signal in cases:
            silero = SileroVad(16000)
            accumulator = UtteranceAccumulator(min_speech_duration_sec=.12, speech_start_chunks=1)
            pcm = (np.clip(signal, -1, 1) * 32767).astype('<i2').tobytes()
            for offset in range(0, len(pcm), 4096):
                chunk = pcm[offset:offset + 4096]
                self.assertIsNone(accumulator.push_chunk(chunk, silero.probability(chunk) >= .5))
            self.assertIsNone(accumulator.flush())

    def test_prefix_tail_preserved_byte_for_byte(self):
        vad = UtteranceAccumulator(prefix_sec=.256, tail_sec=.256,
                                   min_speech_duration_sec=.12, speech_start_chunks=1)
        quiet = np.full(2048, 10, dtype='<i2').tobytes()
        voiced = np.full(2048, 1000, dtype='<i2').tobytes()
        for _ in range(4):
            vad.push_chunk(quiet, False)
        for _ in range(3):
            vad.push_chunk(voiced, True)
        result = None
        for _ in range(6):
            result = vad.push_chunk(quiet, False) or result
        self.assertIsNotNone(result)
        with wave.open(io.BytesIO(result[0])) as reader:
            self.assertEqual(reader.readframes(reader.getnframes()), quiet * 2 + voiced * 3 + quiet * 2)
        self.assertAlmostEqual(result[1], .384)
        self.assertIsNone(vad.flush())

    def test_continuous_audio_is_bounded_and_flush_has_no_duplicates(self):
        vad = UtteranceAccumulator(max_segment_sec=1, min_speech_duration_sec=.12, speech_start_chunks=1)
        chunk = np.full(2048, 1000, dtype='<i2').tobytes()
        results = []
        for _ in range(20):
            result = vad.push_chunk(chunk, True)
            if result:
                results.append(result)
        final = vad.flush()
        if final:
            results.append(final)
        self.assertAlmostEqual(sum(result[1] for result in results), 20 * .128)
        self.assertIsNone(vad.flush())

    def test_per_connection_state_isolated_and_reset(self):
        first, second = SileroVad(16000), SileroVad(16000)
        self.assertIs(first._session, second._session)
        self.assertIsNot(first._state, second._state)
        first.probability(bytes(4096))
        self.assertTrue(np.all(second._state == 0))
        first.reset()
        self.assertTrue(np.all(first._state == 0))

    def test_transient_click_rejected_by_default_settings(self):
        vad = UtteranceAccumulator(
            min_speech_duration_sec=settings.silero_min_speech_sec,
            speech_start_chunks=settings.vad_speech_start_chunks,
        )
        voiced = np.full(2048, 1000, dtype='<i2').tobytes()  # 0.128s chunk
        quiet = np.full(2048, 10, dtype='<i2').tobytes()
        # A single transient keyboard tap / click (1 chunk) never triggers speaking
        self.assertIsNone(vad.push_chunk(voiced, True))
        for _ in range(10):
            self.assertIsNone(vad.push_chunk(quiet, False))
        self.assertIsNone(vad.flush())
