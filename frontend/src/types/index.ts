export interface LiveWpm { wpm: number | null; window_sec: number; }
export type SessionMode = 'A' | 'B';

export interface WebSocketEnvelope<T = unknown> {
  type: 'set_alerts_enabled' | 'start_session' | 'session_started' | 'audio_chunk' | 'vision_metric' | 'speech_segment' | 'realtime_alert' | 'stop_session' | 'session_summary' | 'error' | 'wpm_update';
  session_id: string | null;
  /** Unix epoch timestamp in milliseconds. */
  timestamp_ms: number;
  data: T;
}

export interface Question {
  id: string;
  category: string;
  text: string;
  hint: string;
  topic?: string;
  keywords?: string[];
}

export interface ScenarioSummary {
  id: string;
  title: string;
  description: string;
  target_role: string;
  category?: string;
  icon: string;
  question_count: number;
}

export interface RealtimeAlert {
  category: 'speech' | 'vision';
  code: string;
  message: string;
  timestamp: number;
  sound?: boolean;
  related_segment_id?: string;
  occurred_at_sec?: number;
  dispatched_at_sec?: number;
}

export interface SpeechSegment {
  segment_id?: string;
  question_index?: number;
  revision?: number;
  is_final?: boolean;
  segment_wpm?: number;
  wpm_window_sec?: number;
  timestamp: number;
  speech_start_sec?: number;
  speech_end_sec?: number;
  processed_at_sec?: number;
  transcript: string;
  duration_sec: number;
  word_count: number;
  wpm: number | null;
  fillers: string[];
}

export interface TimelineEvent {
  time: number;
  occurred_at_sec?: number;
  dispatched_at_sec?: number;
  type: string;
  label: string;
  detail: string;
  related_segment_id?: string;
}

export interface SttFailedSegment {
  segment_id: string;
  speech_start_sec: number;
  speech_end_sec: number;
  failed_at_sec: number;
  error_code: string;
}

export interface DataCompleteness {
  has_speech: boolean;
  has_vision: boolean;
  stt_failed_count: number;
  stt_failed_segments: SttFailedSegment[];
  valid_vision_frames: number;
  unmeasurable_vision_frames: number;
  is_partial: boolean;
}

export interface SessionSummary {
  session_id: string;
  mode: SessionMode;
  total_duration_sec: number;
  total_speaking_duration_sec: number;
  total_words_count: number;
  average_wpm: number | null;
  average_wpm_basis?: string;
  target_wpm_range: [number, number];
  gaze_contact_percentage: number | null;
  gaze_measured_sec?: number;
  gaze_deviated_sec?: number;
  vision_thresholds_used?: Array<{ preset: string | null; thresholds: Record<string, number> | null }>;
  system_issues?: Array<{ time: number; code: string; message: string; severity: string }>;
  fillers: {
    total_count: number;
    rate_per_min: number | null;
    ratio_pct?: number | null;
    breakdown: Record<string, number>;
    instances: Array<{ timestamp: number; word: string; related_segment_id?: string }>;
  };
  transcripts: SpeechSegment[];
  timeline_events: TimelineEvent[];
  recommendations: string[];
  alerts_summary?: {
    total_dispatched: number;
    total_suppressed: number;
    cooldown_seconds: number;
    max_alerts_per_period: number;
    alert_sound_enabled: boolean;
    dispatched: Array<Record<string, unknown>>;
    suppressed: Array<Record<string, unknown>>;
  };
  data_completeness?: DataCompleteness;
}

export type IssueSeverity = 'critical' | 'warning' | 'info';
export type IssueActionKey = 'reconnect' | 'check_mic' | 'finish' | 'view_partial' | 'return_setup';

export interface SystemIssue {
  code: 'WS_DISCONNECTED' | 'WS_RECONNECTING' | 'MIC_UNAVAILABLE' | 'STT_FAILED' | 'STT_DELAYED' | 'VISION_UNRELIABLE' | 'REPORT_TIMEOUT';
  priority: number;
  severity: IssueSeverity;
  what: string;
  systemAction: string;
  userActions?: Array<{ label: string; actionKey: IssueActionKey }>;
  timestampMs: number;
}
