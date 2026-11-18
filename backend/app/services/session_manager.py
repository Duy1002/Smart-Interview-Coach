"""Session Manager: Coordinates session lifecycle, synchronization, and final reporting."""

from __future__ import annotations

import time
from typing import Any
from collections import Counter, deque

from app.config import settings
from app.core.alert_engine import AlertEngine
from app.services.speech_metrics import SpeechAnalysisResult


class InterviewSession:
    def __init__(self, session_id: str, mode: str = "B"):
        self.session_id = session_id
        self.mode = mode.upper()  # "A" (no live alerts) or "B" (live alerts)
        self.start_time: float = time.time()
        self.end_time: float | None = None
        self.is_active: bool = True
        
        # Audio & Speech tracking
        self.total_speaking_duration_sec: float = 0.0
        self.total_words_count: int = 0
        self.transcripts: list[dict[str, Any]] = []
        self.detected_fillers: list[dict[str, Any]] = []
        self.recent_speech = deque()
        self.timed_segments = {}

        # Vision tracking
        self.total_vision_frames: int = 0
        self.deviated_vision_frames: int = 0
        self.total_deviation_duration_sec: float = 0.0
        self.is_currently_deviated: bool = False
        self.deviation_started_at: float | None = None
        
        # Timeline events
        self.timeline_events: list[dict[str, Any]] = []
        
        # Alert Controller
        self.alert_engine = AlertEngine(mode=self.mode)

    def replace_timed_segment(self, segment_id, words, spans):
        self.timed_segments[segment_id] = (words, spans)

    @property
    def elapsed_sec(self) -> float:
        return max(0.0, (self.end_time if self.end_time is not None else time.time()) - self.start_time)

    def finish_capture(self):
        if self.end_time is None:
            self.end_time = time.time()

    def current_wpm(self, now: float | None = None) -> dict[str, Any]:
        now = self.elapsed_sec if now is None else now
        cutoff = now - settings.wpm_window_sec
        # STT can complete out of order: filter rather than assuming sorted arrival.
        self.recent_speech = deque(item for item in self.recent_speech if item[1] > cutoff)
        words = duration = 0.0
        for start, end, count in self.recent_speech:
            overlap = max(0.0, min(end, now) - max(start, cutoff))
            if end > start:
                words += count * overlap / (end - start)
                duration += overlap
        window_duration = min(max(now, 0.0), settings.wpm_window_sec)
        for segment_id, (timed, spans) in list(self.timed_segments.items()):
            if spans and max(end for _, end in spans) <= cutoff:
                del self.timed_segments[segment_id]
                continue
            words += sum(cutoff < stamp <= now for _, stamp in timed)
            duration += sum(max(0, min(end, now) - max(start, cutoff)) for start, end in spans)
        return {"wpm": round(words * 60 / window_duration, 1) if window_duration > 0 and words > 0 else None,
                "word_count": round(words, 3), "speaking_duration_sec": round(duration, 3),
                "denominator_sec": window_duration, "rate_basis": "elapsed_window_including_pauses",
                "window_sec": settings.wpm_window_sec, "window_end_sec": round(now, 3),
                "timing_method": "stt_token_emission_times" if self.timed_segments else "no_current_tokens"}

    def record_speech_segment(self, analysis: SpeechAnalysisResult, speech_spans: list[tuple[float, float]] | None = None, timed_segment_id: str | None = None) -> dict[str, Any]:
        """Record an analyzed speech utterance and return any real-time alert."""
        t = round(self.elapsed_sec, 2)
        spans = speech_spans if speech_spans is not None else [(max(0, t - analysis.duration_sec), t)]
        span_duration = sum(end - start for start, end in spans)
        if span_duration > 0 and timed_segment_id is None:
            for start, end in spans:
                self.recent_speech.append((start, end, analysis.word_count * (end - start) / span_duration))
        rolling = self.current_wpm()
        rolling_wpm = rolling["wpm"] or 0.0
        window_words = rolling["word_count"]
        self.total_speaking_duration_sec += analysis.duration_sec
        self.total_words_count += analysis.word_count

        segment_record = {
            "timestamp": t,
            "transcript": analysis.transcript,
            "duration_sec": round(analysis.duration_sec, 2),
            "word_count": analysis.word_count,
            "wpm": rolling_wpm,
            "segment_wpm": analysis.wpm,
            "wpm_window_sec": settings.wpm_window_sec,
            "fillers": analysis.fillers_found,
        }
        self.transcripts.append(segment_record)

        # Record fillers
        for filler in analysis.fillers_found:
            filler_item = {"timestamp": t, "word": filler}
            self.detected_fillers.append(filler_item)
            self.timeline_events.append({
                "time": t,
                "type": "filler",
                "label": f'Từ đệm: "{filler}"',
                "detail": filler,
            })

        # Evaluate real-time speech alerts
        alert_to_send = None

        analysis = analysis._replace(
            wpm=rolling_wpm,
            is_too_fast=window_words >= 4 and rolling_wpm > settings.wpm_fast_alert_threshold,
            is_too_slow=window_words >= 4 and rolling_wpm < settings.wpm_slow_alert_threshold,
        )
        if analysis.is_too_fast:
            self.timeline_events.append({
                "time": t,
                "type": "wpm_fast",
                "label": f"Nói nhanh ({analysis.wpm} WPM)",
                "detail": f"{analysis.wpm} WPM",
            })
            alert_to_send = self.alert_engine.evaluate_alert(
                category="speech",
                code="WPM_TOO_FAST",
                message=f"Bạn đang nói hơi nhanh ({analysis.wpm} WPM). Hãy hít thở sâu và điều chỉnh lại nhịp nói nhé!",
                session_elapsed_sec=t,
            )

        elif analysis.is_too_slow:
            self.timeline_events.append({
                "time": t,
                "type": "wpm_slow",
                "label": f"Nói chậm ({analysis.wpm} WPM)",
                "detail": f"{analysis.wpm} WPM",
            })
            alert_to_send = self.alert_engine.evaluate_alert(
                category="speech",
                code="WPM_TOO_SLOW",
                message=f"Tốc độ nói hiện tại đang hơi chậm ({analysis.wpm} WPM). Hãy duy trì sự tự tin và dứt khoát hơn!",
                session_elapsed_sec=t,
            )

        # Check filler density (e.g. 3 or more fillers in the segment)
        if len(analysis.fillers_found) >= 3 and not alert_to_send:
            alert_to_send = self.alert_engine.evaluate_alert(
                category="speech",
                code="FILLER_BURST",
                message="Bạn đang dùng một vài từ đệm liên tiếp. Hãy tạm dừng một giây để suy nghĩ thay vì đệm từ nhé!",
                session_elapsed_sec=t,
            )

        return {
            "segment": segment_record,
            "alert": alert_to_send,
        }

    def record_vision_metric(self, is_deviated: bool, yaw: float, pitch: float, face_detected: bool) -> dict[str, Any] | None:
        """Process incoming vision data from client MediaPipe."""
        t = round(self.elapsed_sec, 2)
        self.total_vision_frames += 1
        
        if is_deviated:
            self.deviated_vision_frames += 1
            if not self.is_currently_deviated:
                self.is_currently_deviated = True
                self.deviation_started_at = t
        else:
            if self.is_currently_deviated:
                self.is_currently_deviated = False
                dev_duration = round(t - (self.deviation_started_at or t), 2)
                self.total_deviation_duration_sec += dev_duration
                self.deviation_started_at = None

        if is_deviated:
            self.timeline_events.append({
                "time": t,
                "type": "vision_deviation",
                "label": "Hướng mặt lệch khỏi camera",
                "detail": f"Yaw: {yaw:+.1f}°, Pitch: {pitch:+.1f}°",
            })
            return self.alert_engine.evaluate_alert(
                category="vision",
                code="HEAD_DEVIATED",
                message="Hãy hướng mắt và mặt về phía camera để duy trì tương tác tốt với người phỏng vấn nhé!",
                session_elapsed_sec=t,
            )
        return None

    def generate_summary(self) -> dict[str, Any]:
        """Generate full end-of-session report and metrics."""
        self.is_active = False
        total_session_duration = round(self.elapsed_sec, 1)

        # Include pauses in the response session; exclude final STT processing wait.
        duration_minutes = self.elapsed_sec / 60.0
        avg_wpm = round(self.total_words_count / duration_minutes, 1) if duration_minutes > 0 else 0.0

        # Calculate Gaze / Facing ratio
        if self.total_vision_frames > 0:
            contact_ratio = round((1.0 - (self.deviated_vision_frames / self.total_vision_frames)) * 100, 1)
        else:
            contact_ratio = 100.0

        # Filler breakdown
        filler_counts = Counter(f["word"] for f in self.detected_fillers)
        total_fillers = len(self.detected_fillers)
        filler_rate_per_min = round(total_fillers / (total_session_duration / 60.0), 1) if total_session_duration > 0 else 0.0

        # Actionable recommendations based on metrics
        recommendations = []
        if not self.transcripts:
            recommendations.append("Chưa có dữ liệu lời nói để đánh giá tốc độ.")
        elif avg_wpm < settings.target_wpm_min:
            recommendations.append("Tốc độ nói trung bình của bạn hơi chậm. Hãy luyện tập diễn đạt lưu loát và tự tin hơn.")
        elif avg_wpm > settings.target_wpm_max:
            recommendations.append("Bạn nói hơi nhanh so với mức chuẩn 120-150 WPM. Hãy ngắt câu hợp lý để nhà tuyển dụng dễ theo dõi ý tưởng.")
        else:
            recommendations.append("Tốc độ nói của bạn rất tốt và ổn định, duy trì phong độ này nhé!")

        if total_fillers > 5:
            most_common = ", ".join(f'"{k}" ({v} lần)' for k, v in filler_counts.most_common(2))
            recommendations.append(f"Bạn có xu hướng dùng nhiều từ đệm {most_common}. Hãy tập thói quen tạm dừng im lặng (silent pause) thay vì phát ra âm đệm khi cần suy nghĩ.")
        else:
            recommendations.append("Số lượng từ đệm được kiểm soát rất tốt, cách diễn đạt mạch lạc.")

        if contact_ratio < 75.0:
            recommendations.append(f"Tỉ lệ hướng về camera đạt {contact_ratio}%. Bạn hay quay đầu đi chỗ khác khi suy nghĩ. Hãy cố gắng duy trì ánh mắt hướng về ống kính.")
        else:
            recommendations.append(f"Khả năng duy trì giao tiếp mắt tuyệt vời ({contact_ratio}%). Tạo cảm giác rất chuyên nghiệp và tập trung.")

        return {
            "session_id": self.session_id,
            "mode": self.mode,
            "total_duration_sec": total_session_duration,
            "total_speaking_duration_sec": round(self.total_speaking_duration_sec, 1),
            "total_words_count": self.total_words_count,
            "average_wpm": avg_wpm,
            "average_wpm_basis": "session_elapsed_including_pauses",
            "target_wpm_range": [settings.target_wpm_min, settings.target_wpm_max],
            "gaze_contact_percentage": contact_ratio,
            "fillers": {
                "total_count": total_fillers,
                "rate_per_min": filler_rate_per_min,
                "breakdown": dict(filler_counts),
                "instances": self.detected_fillers,
            },
            "transcripts": self.transcripts,
            "timeline_events": sorted(self.timeline_events, key=lambda x: x["time"]),
            "recommendations": recommendations,
        }
