"""Audio utilities and Energy-based Voice Activity Detection (VAD).

Adapted from D:\\VoiceAgent\\voice-service\\callbot_voice\\listen\\audio.py
"""

from __future__ import annotations

import array
import struct
import time
from typing import Callable, Optional

from app.config import settings


def _i16(pcm: bytes) -> array.array:
    if len(pcm) % 2:
        pcm = pcm[: len(pcm) - 1]
    samples = array.array("h")
    samples.frombytes(pcm)
    return samples


def pcm16_rms(pcm: bytes) -> float:
    """Calculate Root Mean Square (RMS) energy of PCM16 samples."""
    samples = _i16(pcm)
    if not samples:
        return 0.0
    acc = 0
    for sample in samples:
        acc += sample * sample
    return (acc / len(samples)) ** 0.5


def resample_pcm16(pcm: bytes, src_rate: int, dst_rate: int) -> bytes:
    """Resample 16-bit PCM bytes between sample rates."""
    if src_rate == dst_rate:
        return pcm if len(pcm) % 2 == 0 else pcm[: len(pcm) - 1]
    samples = _i16(pcm)
    if not samples:
        return b""
    if src_rate == dst_rate * 2:
        return array.array("h", samples[::2]).tobytes()
    if dst_rate == src_rate * 2:
        out = array.array("h")
        for sample in samples:
            out.append(sample)
            out.append(sample)
        return out.tobytes()
    ratio = src_rate / dst_rate
    out_len = max(1, int(len(samples) / ratio))
    out = array.array("h")
    last = len(samples) - 1
    for index in range(out_len):
        pos = index * ratio
        left = int(pos)
        right = left + 1 if left < last else last
        frac = pos - left
        value = samples[left] * (1.0 - frac) + samples[right] * frac
        if value > 32767:
            value = 32767
        elif value < -32768:
            value = -32768
        out.append(int(value))
    return out.tobytes()


def pcm16_to_wav(pcm: bytes, sample_rate: int, channels: int = 1) -> bytes:
    """Pack raw PCM16 bytes into a standard WAV container."""
    if len(pcm) % 2:
        pcm = pcm[: len(pcm) - 1]
    data_size = len(pcm)
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + data_size,
        b"WAVE",
        b"fmt ",
        16,
        1,  # PCM
        channels,
        sample_rate,
        sample_rate * channels * 2,
        channels * 2,
        16,
        b"data",
        data_size,
    )
    return header + pcm


class UtteranceAccumulator:
    """Accumulates streamed PCM16 chunks and detects complete speech segments (utterances)."""

    def __init__(
        self,
        sample_rate: int = 16000,
        silence_threshold_rms: float = 450.0,
        silence_duration_sec: float = 0.65,
        min_speech_duration_sec: float = 0.75,
        prefix_sec: float = 0.333,
        tail_sec: float = 0.6,
        max_segment_sec: float = 12.0,
        speech_start_chunks: int = 2,
    ):
        self.sample_rate = sample_rate
        self.silence_threshold_rms = silence_threshold_rms
        self.silence_duration_sec = silence_duration_sec
        self.min_speech_duration_sec = min_speech_duration_sec
        self.prefix_bytes = int(sample_rate * prefix_sec) * 2
        self.tail_bytes = int(sample_rate * tail_sec) * 2
        self.max_segment_sec = max_segment_sec
        self.speech_start_chunks = speech_start_chunks
        self.preroll = bytearray()

        self._reset()

    def _reset(self):
        self.buffer = bytearray()
        self.speech_chunks_count = 0
        self.is_speaking = False
        self.voiced_samples = 0
        self.silent_samples = 0
        self.first_voice_offset: Optional[int] = None
        self.last_voice_end = 0

    def _finish(self):
        # Gate eligibility by voiced frames, but measure true utterance span from first to last speech frame
        # (including unvoiced consonants and natural intra-phrase syllable gaps).
        voiced_duration = self.voiced_samples / self.sample_rate
        start_byte = self.first_voice_offset if self.first_voice_offset is not None else 0
        raw_span = max(0.0, (self.last_voice_end - start_byte) / (self.sample_rate * 2))
        # Include ~0.12s natural consonant/syllable release at phrase end
        utterance_duration = max(voiced_duration, raw_span + 0.12) if voiced_duration > 0 else 0.0
        pcm = bytes(self.buffer[:self.last_voice_end + self.tail_bytes])
        eligible = self.is_speaking and voiced_duration >= self.min_speech_duration_sec
        self._reset()
        if eligible:
            return pcm16_to_wav(pcm, self.sample_rate), utterance_duration, time.time()
        return None

    def push_chunk(self, pcm_chunk: bytes, is_voice: bool | None = None) -> Optional[tuple[bytes, float, float]]:
        """Return WAV, classified-voice duration, timestamp; WAV includes context.

        Silence is measured in audio samples, independent of network/STT delays.
        WebSocket supplies Silero decisions; RMS is retained for standalone callers.
        """
        pcm_chunk = pcm_chunk[:len(pcm_chunk) // 2 * 2]
        if not pcm_chunk:
            return None
        samples = len(pcm_chunk) // 2
        voiced = is_voice if is_voice is not None else pcm16_rms(pcm_chunk) >= self.silence_threshold_rms
        if voiced:
            if not self.buffer:
                self.buffer.extend(self.preroll)
                self.preroll.clear()
            if self.first_voice_offset is None:
                self.first_voice_offset = len(self.buffer)
            self.buffer.extend(pcm_chunk)
            self.last_voice_end = len(self.buffer)
            self.voiced_samples += samples
            self.speech_chunks_count += 1
            self.is_speaking = self.speech_chunks_count >= self.speech_start_chunks
            self.silent_samples = 0
        elif not self.is_speaking:
            # Discard isolated noise and never accumulate idle silence.
            pending = self.buffer + pcm_chunk
            self.preroll.extend(pending)
            self.preroll = self.preroll[-self.prefix_bytes:] if self.prefix_bytes else bytearray()
            self._reset()
        else:
            self.buffer.extend(pcm_chunk)
            self.silent_samples += samples
            if self.silent_samples / self.sample_rate >= self.silence_duration_sec:
                return self._finish()
        if self.is_speaking and len(self.buffer) / (self.sample_rate * 2) >= self.max_segment_sec:
            context = bytes(self.buffer[-self.prefix_bytes:]) if self.prefix_bytes else b''
            result = self._finish()
            self.preroll = bytearray(context)
            return result
        return None

    def flush(self) -> Optional[tuple[bytes, float, float]]:
        """Apply the same minimum voiced duration at session end."""
        return self._finish()
