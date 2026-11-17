"""Silero VAD: speech probability for browser PCM16, so a cough is not a turn.

ONNX call shape follows Silero's own wrapper (512-sample windows at 16 kHz,
64-sample context, recurrent state (2, 1, 128)). The model is bundled in
`models/` — see `models/README.md` for source and licence.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np

from app.services.audio_vad import resample_pcm16

_MODEL_PATH = Path(__file__).parent / "models" / "silero_vad.onnx"
_RATE = 16000
_WINDOW = 512
_CONTEXT = 64

_session = None


def _load_session():
    global _session
    if _session is None:
        import onnxruntime

        opts = onnxruntime.SessionOptions()
        opts.inter_op_num_threads = 1
        opts.intra_op_num_threads = 1
        _session = onnxruntime.InferenceSession(
            str(_MODEL_PATH), providers=["CPUExecutionProvider"], sess_options=opts
        )
    return _session


class SileroVad:
    """Per-call Silero state over one shared ONNX session."""

    def __init__(self, input_rate: int) -> None:
        self.input_rate = input_rate
        self._session = _load_session()
        self._sr = np.array(_RATE, dtype=np.int64)
        self._pending = np.zeros(0, dtype=np.float32)
        self._last = 0.0
        self.reset()

    def reset(self) -> None:
        self._state = np.zeros((2, 1, 128), dtype=np.float32)
        self._context = np.zeros((1, _CONTEXT), dtype=np.float32)
        self._pending = np.zeros(0, dtype=np.float32)
        self._last = 0.0

    def probability(self, pcm: bytes) -> float:
        """Highest speech probability over the windows this chunk completes.

        A chunk shorter than one window returns the previous value, so a caller
        can ask on every chunk without stalling.
        """
        pcm16k = resample_pcm16(pcm, self.input_rate, _RATE)
        if pcm16k:
            samples = np.frombuffer(pcm16k, dtype=np.int16).astype(np.float32) / 32768.0
            self._pending = np.concatenate((self._pending, samples))
        best: float | None = None
        while len(self._pending) >= _WINDOW:
            window = self._pending[:_WINDOW].reshape(1, _WINDOW)
            self._pending = self._pending[_WINDOW:]
            x = np.concatenate((self._context, window), axis=1)
            out, self._state = self._session.run(
                None, {"input": x, "state": self._state, "sr": self._sr}
            )
            self._context = x[:, -_CONTEXT:]
            prob = float(out[0][0])
            best = prob if best is None else max(best, prob)
        if best is not None:
            self._last = best
        return self._last

