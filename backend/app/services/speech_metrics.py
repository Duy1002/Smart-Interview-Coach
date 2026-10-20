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

        # Detect phrase fillers first (e.g. "thì là")
        fillers_found: list[str] = []
        for phrase in self.phrase_fillers:
            if phrase in text:
                matches = text.count(phrase)
                fillers_found.extend([phrase] * matches)

        # Extract words
        raw_words = [w for w in _WORD_SPLIT.split(text) if w]
        
        # Check single-word fillers
        for w in raw_words:
            if w in self.single_word_fillers:
                fillers_found.append(w)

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
