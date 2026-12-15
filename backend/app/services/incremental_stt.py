"""One decoder worker per session: replace pending partials, prioritize finals."""
import asyncio
from collections import deque
import re


def timed_words(result: dict, offset: float) -> list[tuple[str, float]]:
    tokens, stamps = result.get('tokens', []), result.get('timestamps', [])
    if result.get('text', '').strip() and not tokens:
        raise ValueError('STT did not return token timestamps')
    if len(tokens) != len(stamps):
        raise ValueError('STT token/timestamp length mismatch')
    text, char_times = '', []
    for token, stamp in zip(tokens, stamps):
        token = token.replace('\u2581', ' ').lower()
        text += token
        char_times.extend([offset + float(stamp)] * len(token))
    return [(m.group(), char_times[m.start()]) for m in re.finditer(r'\w+', text)]


def remove_boundary_overlap(previous, current, boundary, tolerance=.4):
    """Deduplicate matching tokens localized to shared audio at a forced cut.

    Applied only to context carried from the previous bounded segment, never
    across a natural pause. Emission times are approximate, so keep tolerance
    limited to the shared context rather than deduplicating whole sentences.
    """
    for count in range(min(6, len(previous), len(current)), 0, -1):
        left, right = previous[-count:], current[:count]
        if ([w for w, _ in left] == [w for w, _ in right]
                and all(boundary - tolerance <= a <= boundary and boundary <= b <= boundary + tolerance
                        and abs(a - b) <= tolerance for (_, a), (_, b) in zip(left, right))):
            return current[count:]
    return current


class IncrementalDecoder:
    def __init__(self, decode, deliver):
        self.decode, self.deliver = decode, deliver
        self.finals = deque()
        self.partial = None
        self.finalized = set()
        self.wake = asyncio.Event()
        self.task = asyncio.create_task(self.run())
        self.failure = None
        self.active_job = None

    def submit(self, job):
        if self.failure:
            raise RuntimeError('Decoder worker failed') from self.failure
        if job['final']:
            if len(self.finals) >= 8:
                raise RuntimeError('STT queue full')
            self.finalized.add(job['id'])
            self.finals.append(job)
            if self.partial and self.partial['id'] == job['id']:
                self.partial = None
        elif job['id'] not in self.finalized:
            self.partial = job
        self.wake.set()

    async def run(self):
        try:
            while True:
                await self.wake.wait()
                self.wake.clear()
                while self.finals or self.partial:
                    self.busy = True
                    job = self.finals.popleft() if self.finals else self.partial
                    if job is self.partial:
                        self.partial = None
                    self.active_job = job
                    try:
                        result = await self.decode(job['wav'])
                        error = None
                    except Exception as exc:
                        result, error = None, exc
                    if job['final'] or job['id'] not in self.finalized:
                        await self.deliver(job, result, error)
                    self.active_job = None
                    self.busy = False
                # A separate event lets drain observe completion without polling.
        except Exception as exc:
            self.failure = exc
            raise

    async def drain(self):
        # Wait for the active decode as well as queued jobs.
        while self.finals or self.partial or getattr(self, 'busy', False):
            if self.failure:
                raise RuntimeError('Decoder worker failed') from self.failure
            await asyncio.sleep(.01)
        if self.failure:
            raise RuntimeError('Decoder worker failed') from self.failure

    def pending_jobs(self):
        """Metadata snapshots only; never expose retained audio buffers."""
        jobs = [self.active_job, *self.finals, self.partial]
        latest = {}
        for job in jobs:
            if job is not None:
                latest[job['id']] = {key: job[key] for key in ('id', 'owned_start', 'end')}
        return list(latest.values())

    async def close(self):
        self.task.cancel()
        try:
            await self.task
        except asyncio.CancelledError:
            pass
        except Exception:
            # Worker failures are reported by drain; disconnect cleanup must finish.
            pass
