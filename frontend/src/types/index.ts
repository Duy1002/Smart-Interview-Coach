export type SessionMode = 'A' | 'B';

export interface Question {
  id: string;
  category: string;
  text: string;
  hint: string;
  topic?: string;
}

export interface ScenarioSummary {
  id: string;
  title: string;
  description: string;
  target_role: string;
  icon: string;
  question_count: number;
}

export interface RealtimeAlert {
  category: 'speech' | 'vision';
  code: string;
  message: string;
  timestamp: number;
  sound?: boolean;
}

export interface SpeechSegment {
  timestamp: number;
  transcript: string;
  duration_sec: number;
  word_count: number;
  wpm: number;
  fillers: string[];
}

export interface TimelineEvent {
  time: number;
  type: string;
  label: string;
  detail: string;
}

export interface SessionSummary {
  session_id: string;
  mode: SessionMode;
  total_duration_sec: number;
  total_speaking_duration_sec: number;
  total_words_count: number;
  average_wpm: number;
  target_wpm_range: [number, number];
  gaze_contact_percentage: number;
  fillers: {
    total_count: number;
    rate_per_min: number;
    breakdown: Record<string, number>;
    instances: Array<{ timestamp: number; word: string }>;
  };
  transcripts: SpeechSegment[];
  timeline_events: TimelineEvent[];
  recommendations: string[];
}
