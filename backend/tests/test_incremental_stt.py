import asyncio
import unittest
from unittest.mock import patch
from app.services.incremental_stt import IncrementalDecoder, timed_words, remove_boundary_overlap
from app.services.session_manager import InterviewSession
from app.services.speech_metrics import SpeechMetricsCalculator


class IncrementalTests(unittest.IsolatedAsyncioTestCase):
    async def test_final_supersedes_inflight_and_pending_partials(self):
        gate, started = asyncio.Event(), asyncio.Event()
        calls, delivered = [], []
        async def decode(wav):
            calls.append(wav)
            if wav == b'first':
                started.set()
                await gate.wait()
            return {'text': 'ok'}
        async def deliver(job, result, error):
            delivered.append(job['wav'])
        worker = IncrementalDecoder(decode, deliver)
        try:
            worker.submit({'id': 'one', 'final': False, 'wav': b'first'})
            await started.wait()
            worker.submit({'id': 'one', 'final': False, 'wav': b'obsolete'})
            worker.submit({'id': 'one', 'final': True, 'wav': b'final'})
            gate.set()
            await asyncio.wait_for(worker.drain(), 2)
            self.assertEqual(calls, [b'first', b'final'])
            self.assertEqual(delivered, [b'final'])
        finally:
            await worker.close()

    async def test_error_and_next_segment_do_not_deadlock(self):
        delivered = []
        async def decode(wav):
            if wav == b'bad':
                raise RuntimeError('network failure')
            return {}
        async def deliver(job, result, error):
            delivered.append((job['id'], bool(error)))
        worker = IncrementalDecoder(decode, deliver)
        try:
            worker.submit({'id': 'one', 'final': True, 'wav': b'bad'})
            worker.submit({'id': 'two', 'final': True, 'wav': b'good'})
            await asyncio.wait_for(worker.drain(), 2)
            self.assertEqual(delivered, [('one', True), ('two', False)])
        finally:
            await worker.close()

    async def test_close_cancels_active_decode(self):
        started = asyncio.Event()
        async def decode(wav):
            started.set()
            await asyncio.sleep(100)
        worker = IncrementalDecoder(decode, None)
        worker.submit({'id': 'one', 'final': False, 'wav': b'x'})
        await started.wait()
        await asyncio.wait_for(worker.close(), 1)
        self.assertTrue(worker.task.done())


class TokenMetricsTests(unittest.TestCase):
    def test_overlap_removes_shared_boundary_not_later_repetition(self):
        self.assertEqual(remove_boundary_overlap([('web', 11.9)], [('web', 12.1), ('hoc', 12.5)], 12), [('hoc', 12.5)])
        repeated = [('web', 12.6)]
        self.assertEqual(remove_boundary_overlap([('web', 11.9)], repeated, 12), repeated)

    def test_subwords_merge_and_timing_uses_audio_offset(self):
        result = {'tokens': [' ', 'em', ' ', 'fi', 'le'], 'timestamps': [0, .1, .3, .4, .5]}
        self.assertEqual(timed_words(result, 10), [('em', 10.1), ('file', 10.4)])

    def test_revisions_replace_contributions_and_final_counts_once(self):
        with patch('app.services.session_manager.time.time', return_value=1000) as clock:
            session = InterviewSession('test', 'A')
            clock.return_value = 1003
            session.replace_timed_segment('one', [('em', 1)], [(0, 3)])
            session.replace_timed_segment('one', [('em', 1), ('hoc', 2)], [(0, 3)])
            self.assertEqual(session.current_wpm()['word_count'], 2)
            self.assertEqual(session.total_words_count, 0)
            analysis = SpeechMetricsCalculator().analyze_segment('em hoc', 3)
            session.record_speech_segment(analysis, [(0, 3)], timed_segment_id='one')
            self.assertEqual(session.total_words_count, 2)
            self.assertEqual(session.current_wpm()['word_count'], 2)
            self.assertIsNone(session.current_wpm(30)['wpm'])
