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
    ):
        self.sample_rate = sample_rate
        self.silence_threshold_rms = silence_threshold_rms
        self.silence_duration_sec = silence_duration_sec
        self.min_speech_duration_sec = min_speech_duration_sec

        self.buffer = bytearray()
        self.speech_chunks_count = 0
        self.is_speaking = False
        self.silence_started_at: Optional[float] = None
        self.speech_start_time: Optional[float] = None

    def push_chunk(self, pcm_chunk: bytes) -> Optional[tuple[bytes, float, float]]:
        """
        Feed a PCM16 chunk.
        Returns (wav_bytes, duration_seconds, end_timestamp) if a speech segment is completed, else None.
        """
        now = time.time()
        rms = pcm16_rms(pcm_chunk)
        is_voiced = rms >= self.silence_threshold_rms

        if is_voiced:
            if not self.is_speaking:
                self.speech_chunks_count += 1
                if self.speech_chunks_count >= 2:
                    self.is_speaking = True
                    self.speech_start_time = now
            self.silence_started_at = None
            self.buffer.extend(pcm_chunk)
        else:
            if self.is_speaking:
                self.buffer.extend(pcm_chunk)
                if self.silence_started_at is None:
                    self.silence_started_at = now
                elif (now - self.silence_started_at) >= self.silence_duration_sec:
                    # Speech segment ended due to silence
                    pcm_data = bytes(self.buffer)
                    duration_sec = len(pcm_data) / (self.sample_rate * 2)

                    # Reset state
                    self.buffer.clear()
                    self.is_speaking = False
                    self.speech_chunks_count = 0
                    self.silence_started_at = None
                    self.speech_start_time = None

                    if duration_sec >= self.min_speech_duration_sec:
                        wav = pcm16_to_wav(pcm_data, self.sample_rate)
                        return wav, duration_sec, now
            else:
                self.speech_chunks_count = 0
                # Keep a tiny ring buffer of lead-in audio if needed (e.g. 200ms)
                if len(self.buffer) > self.sample_rate * 2 * 0.2:
                    self.buffer = self.buffer[-(int(self.sample_rate * 2 * 0.2)):]
                self.buffer.extend(pcm_chunk)

        return None

    def flush(self) -> Optional[tuple[bytes, float, float]]:
        """Flush remaining buffered speech upon session end."""
        now = time.time()
        if self.is_speaking and len(self.buffer) > 0:
            pcm_data = bytes(self.buffer)
            duration_sec = len(pcm_data) / (self.sample_rate * 2)
            self.buffer.clear()
            self.is_speaking = False
            if duration_sec >= 0.5:
                wav = pcm16_to_wav(pcm_data, self.sample_rate)
                return wav, duration_sec, now
        self.buffer.clear()
        return None
