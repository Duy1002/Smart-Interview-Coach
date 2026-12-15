"""Offline regressions for TASK-03..06: synthetic PCM and mocked STT/VAD."""
import asyncio
import unittest
from unittest.mock import AsyncMock, PropertyMock, patch

from fastapi.testclient import TestClient
from app.main import app
from app.core.alert_engine import AlertEngine
from app.services.session_manager import InterviewSession
from app.services.incremental_stt import IncrementalDecoder
from app.services.speech_metrics import SpeechMetricsCalculator
from app import config as settings_mod
from app.config import Settings


class Phase2Tests(unittest.TestCase):
    def test_gap_settings_validate_and_load(self):
        config = Settings.from_env({'AUDIO_GAP_THRESHOLD_SEC': '2', 'VISION_MAX_GAP_SEC': '.5'})
        self.assertEqual(config.audio_gap_threshold_sec, 2)
        self.assertEqual(config.vision_max_gap_sec, .5)
        for field in ['AUDIO_GAP_THRESHOLD_SEC', 'VISION_MAX_GAP_SEC']:
            with self.assertRaises(ValueError):
                Settings.from_env({field: '0'})

    def test_measured_no_fillers_remains_zero(self):
        session = InterviewSession('measured', 'A')
        session.end_time = session.start_time + 10
        session.record_speech_segment(SpeechMetricsCalculator().analyze_segment('hello world', 2),
                                      [(1, 3)])
        summary = session.generate_summary()
        self.assertEqual(summary['fillers']['rate_per_min'], 0)
        self.assertEqual(summary['average_wpm'], 56.6)

    def test_empty_metrics_are_null(self):
        session = InterviewSession('empty')
        session.end_time = session.start_time + 10
        summary = session.generate_summary()
        self.assertIsNone(summary['average_wpm'])
        self.assertIsNone(summary['fillers']['rate_per_min'])
        self.assertIsNone(summary['gaze_contact_percentage'])

    def test_alert_time_mute_and_regression(self):
        engine = AlertEngine()
        self.assertIsNotNone(engine.evaluate_alert('speech', 'FAST', '', 0))
        with patch('time.time', return_value=-1000):
            self.assertIsNotNone(engine.evaluate_alert('speech', 'FAST', '', 20))
        engine.muted = True
        self.assertIsNone(engine.evaluate_alert('vision', 'HEAD', '', 21))
        self.assertEqual(engine.suppressed_alerts[-1]['reason'], 'user_muted')
        self.assertEqual(len(engine.alert_history), 2)
        engine.muted = False
        self.assertIsNone(engine.evaluate_alert('speech', 'FAST', '', 1))
        self.assertEqual(engine.suppressed_alerts[-1]['reason'], 'cooldown_active')
        self.assertIsNotNone(engine.evaluate_alert('vision', 'HEAD', '', 36))
        self.assertIsNone(engine.evaluate_alert('speech', 'FAST', '', 60))
        self.assertEqual(engine.suppressed_alerts[-1]['reason'], 'quota_exceeded')

    def vision(self, session, t, deviated=True, reliable=True, **extra):
        return session.record_vision_metric(deviated, 30, 0, reliable, reliable,
                                            timestamp=t, **extra)

    def test_sustained_vision_has_one_edge_and_rearms(self):
        session = InterviewSession('vision')
        for t in range(31):
            self.vision(session, t, deviation_seconds=999)
        self.assertEqual(len(session.timeline_events), 1)
        self.assertEqual(session.alert_engine.total_alerts_dispatched, 1)
        self.vision(session, 31, False)
        for t in range(32, 39):
            self.vision(session, t)
        self.assertEqual(len(session.timeline_events), 2)
        self.assertIn('occurred_at_sec', session.timeline_events[0])

    def test_single_frame_client_window_cannot_trigger(self):
        session = InterviewSession('single')
        self.assertIsNone(self.vision(session, 0, deviation_seconds=999))
        self.assertIsNone(session.generate_summary()['gaze_contact_percentage'])

    def test_irregular_frames_time_weighted_and_loss_closes_interval(self):
        session = InterviewSession('irregular')
        for t in [0, .1, .2, .3, 1, 2]:
            self.vision(session, t, False)
        self.vision(session, 3, True)
        self.vision(session, 4, True)
        self.vision(session, 5, reliable=False)
        summary = session.generate_summary()
        self.assertEqual(summary['gaze_measured_sec'], 5)
        self.assertEqual(summary['gaze_deviated_sec'], 2)
        self.assertEqual(summary['gaze_contact_percentage'], 60)

    def test_gap_excluded_and_finish_tail_counted_once(self):
        session = InterviewSession('gap')
        self.vision(session, 0)
        self.vision(session, 10)
        self.assertEqual(session.gaze_measured_sec, 0)
        with patch('time.time', return_value=session.start_time + 10.5):
            session.finish_capture()
            session.finish_capture()
        summary = session.generate_summary()
        self.assertEqual(summary['gaze_measured_sec'], .5)
        self.assertEqual(summary['gaze_deviated_sec'], .5)


class AudioTimelineTests(unittest.TestCase):
    def test_websocket_toggle_suppresses_without_spending_quota(self):
        clock = [0.0]
        with patch('app.api.websocket.SileroVad'), \
             patch.object(InterviewSession, 'elapsed_sec', new_callable=PropertyMock) as elapsed:
            elapsed.side_effect = lambda: clock[0]
            with TestClient(app).websocket_connect('/ws/session') as ws:
                def send(kind, data):
                    ws.send_json({'type': kind, 'session_id': 'muted', 'timestamp_ms': 1, 'data': data})
                send('start_session', {'mode': 'B'})
                self.assertEqual(ws.receive_json()['type'], 'session_started')
                send('set_alerts_enabled', {'enabled': False})
                for t in range(6):
                    clock[0] = t
                    send('vision_metric', {'is_deviated': True, 'yaw': 30, 'pitch': 0,
                                           'face_detected': True, 'landmarks_reliable': True,
                                           'preset': 'strict', 'thresholds': {'yaw': 18, 'pitch': 15}})
                    send('barrier', {})
                    self.assertEqual(ws.receive_json()['data']['code'], 'UNKNOWN_EVENT')
                send('stop_session', {})
                while True:
                    message = ws.receive_json()
                    if message['type'] == 'session_summary':
                        summary = message['data']
                        self.assertEqual(summary['alerts_summary']['total_dispatched'], 0)
                        self.assertEqual(summary['alerts_summary']['suppressed'][0]['reason'], 'user_muted')
                        self.assertEqual(summary['vision_thresholds_used'][0]['preset'], 'strict')
                        break

    def run_audio(self, skew=0, timeout=False, gap=False, failed=False):
        clock = [0.0]
        async def decode(_):
            if failed:
                raise RuntimeError('synthetic failure')
            return {'text': 'one two', 'tokens': ['one', ' two'], 'timestamps': [.01, .15]}
        original_wait = asyncio.wait_for
        async def fake_timeout(awaitable, timeout):
            if timeout == 60:
                awaitable.close()
                raise asyncio.TimeoutError
            return await original_wait(awaitable, timeout)
        def probability(_):
            if gap:
                clock[0] += 5
            return 1
        with patch('app.api.websocket.SileroVad') as vad, \
             patch('app.api.websocket.stt_client.transcribe_details', side_effect=decode), \
             patch.object(settings_mod.settings, 'silero_min_speech_sec', 0.12), \
             patch.object(InterviewSession, 'elapsed_sec', new_callable=PropertyMock) as elapsed:
            elapsed.side_effect = lambda: clock[0]
            vad.return_value.probability.side_effect = probability
            with patch('app.api.websocket.asyncio.wait_for', fake_timeout if timeout else original_wait):
                with TestClient(app).websocket_connect('/ws/session') as ws:
                    def send(kind, data):
                        ws.send_json({'type': kind, 'session_id': 'audio', 'timestamp_ms': 100000 + skew * 1000, 'data': data})
                    send('start_session', {'mode': 'B', 'alerts_enabled': False})
                    self.assertEqual(ws.receive_json()['type'], 'session_started')
                    send('set_alerts_enabled', {'enabled': True})
                    # Missing face_detected must not create measured vision.
                    send('vision_metric', {'is_deviated': True, 'deviation_seconds': 999})
                    for _ in range(2):
                        chunk = bytes(4096)
                        send('audio_chunk', {'encoding': 'pcm_s16le', 'sample_rate_hz': 16000, 'channels': 1, 'byte_length': len(chunk)})
                        ws.send_bytes(chunk)
                    send('stop_session', {})
                    messages = []
                    while True:
                        message = ws.receive_json()
                        messages.append(message)
                        if message['type'] == 'session_summary':
                            return message['data'], messages
                        self.assertNotEqual(message.get('data', {}).get('code'), 'SESSION_FAILED')

    def test_clock_skew_does_not_change_spans_or_wpm_and_final_drain_delivers(self):
        results = [self.run_audio(skew)[0] for skew in [-5, 0, 5]]
        segments = [summary['transcripts'][0] for summary in results]
        for segment in segments:
            self.assertEqual(segment['speech_start_sec'], 0)
            self.assertEqual(segment['speech_end_sec'], .26)
            self.assertEqual(segment['word_count'], 2)
        self.assertEqual([s['wpm'] for s in segments], [segments[0]['wpm']] * 3)
        self.assertFalse(results[0]['data_completeness']['has_vision'])
        self.assertEqual(results[0]['data_completeness']['unmeasurable_vision_frames'], 1)

    def test_audio_gap_recorded_without_inserting_audio(self):
        summary, _ = self.run_audio(gap=True)
        self.assertEqual(summary['system_issues'][0]['code'], 'AUDIO_GAP')
        self.assertEqual(summary['transcripts'][0]['speech_end_sec'], .26)

    def test_drain_timeout_returns_partial_summary(self):
        summary, _ = self.run_audio(timeout=True)
        self.assertTrue(summary['data_completeness']['is_partial'])
        self.assertEqual(summary['data_completeness']['stt_failed_segments'][0]['error_code'], 'STT_TIMEOUT')
        self.assertIsNone(summary['average_wpm'])

    def test_failed_stt_segment_wpm_is_null(self):
        summary, messages = self.run_audio(failed=True)
        segment = next(m['data'] for m in messages if m['type'] == 'speech_segment')
        self.assertIsNone(segment['wpm'])
        self.assertTrue(summary['data_completeness']['is_partial'])


class PendingDecoderTests(unittest.IsolatedAsyncioTestCase):
    async def test_active_and_queued_jobs_survive_drain_timeout_snapshot(self):
        entered = asyncio.Event()
        async def blocked(_):
            entered.set()
            await asyncio.Event().wait()
        decoder = IncrementalDecoder(blocked, AsyncMock())
        try:
            decoder.submit({'id': 'active', 'final': True, 'wav': b'private', 'owned_start': 0, 'end': 1})
            await entered.wait()
            decoder.submit({'id': 'queued', 'final': True, 'wav': b'private', 'owned_start': 1, 'end': 2})
            with self.assertRaises(asyncio.TimeoutError):
                await asyncio.wait_for(decoder.drain(), .02)
            pending = decoder.pending_jobs()
            self.assertEqual([j['id'] for j in pending], ['active', 'queued'])
            self.assertNotIn('wav', pending[0])
        finally:
            await decoder.close()
