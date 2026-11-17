"""Speech Metrics Calculation: Vietnamese Filler Detection and WPM."""

from __future__ import annotations

import re
from typing import NamedTuple

from app.config import settings

_WORD_SPLIT = re.compile(r"[^\wàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệđìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]+", re.UNICODE)


class SpeechAnalysisResult(NamedTuple):
    transcript: str
    words: list[str]
    word_count: int
    duration_sec: float
    wpm: float
    fillers_found: list[str]
    is_too_fast: bool
    is_too_slow: bool


class SpeechMetricsCalculator:
    def __init__(self, fillers: list[str] | None = None):
        self.fillers = fillers or settings.vietnamese_fillers
        self.single_word_fillers = {f.lower() for f in self.fillers if " " not in f}
        self.phrase_fillers = [f.lower() for f in self.fillers if " " in f]

    def analyze_segment(self, transcript: str, duration_sec: float) -> SpeechAnalysisResult:
        """Analyze a transcript segment for word count, WPM, and filler words."""
        text = transcript.strip().lower()
        if not text or duration_sec <= 0:
            return SpeechAnalysisResult(
                transcript=text,
                words=[],
                word_count=0,
                duration_sec=duration_sec,
                wpm=0.0,
                fillers_found=[],
                is_too_fast=False,
                is_too_slow=False,
            )

        raw_words = [w for w in _WORD_SPLIT.split(text) if w]
        # Match whole token sequences; tolerate punctuation/extra whitespace.
        phrases = sorted((p.split() for p in self.phrase_fillers), key=len, reverse=True)
        fillers_found: list[str] = []
        index = 0
        while index < len(raw_words):
            phrase = next((p for p in phrases if raw_words[index:index + len(p)] == p), None)
            if phrase:
                fillers_found.append(" ".join(phrase))
                index += len(phrase)
            else:
                if raw_words[index] in self.single_word_fillers:
                    fillers_found.append(raw_words[index])
                index += 1

        word_count = len(raw_words)
        
        # Calculate WPM
        duration_min = duration_sec / 60.0
        wpm = round(word_count / duration_min, 1) if duration_min > 0 else 0.0

        # WPM alerts only meaningful when utterance has enough words (>= 4 words)
        is_too_fast = (word_count >= 4) and (wpm > settings.wpm_fast_alert_threshold)
        is_too_slow = (word_count >= 4) and (wpm < settings.wpm_slow_alert_threshold)

        return SpeechAnalysisResult(
            transcript=text,
            words=raw_words,
            word_count=word_count,
            duration_sec=duration_sec,
            wpm=wpm,
            fillers_found=fillers_found,
            is_too_fast=is_too_fast,
            is_too_slow=is_too_slow,
        )
