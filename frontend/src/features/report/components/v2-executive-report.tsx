import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  Clock,
  Compass,
  Gauge,
  Home,
  Info,
  Lightbulb,
  MessageSquare,
  ShieldAlert,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
} from 'recharts';
import { Question, SessionSummary, SpeechSegment, SttFailedSegment, TimelineEvent } from '../../../types';
import { Button } from '../../../components/ui/button';
import { cn } from '../../../utils/cn';

interface V2ExecutiveReportProps {
  summary: SessionSummary;
  hasVisionData: boolean;
  questions?: Question[];
  onPracticeAgain: () => void;
  onHome: () => void;
  onClearData?: () => void;
}

type ReportTab = 'overview' | 'timeline' | 'transcript';
type TimelineFilter = 'all' | 'alerts' | 'issues';
type TranscriptFilter = 'all' | 'warnings' | 'fillers' | 'failed';

const TIMELINE_TYPE_LABELS: Record<string, string> = {
  wpm_fast: 'Tốc độ nói',
  wpm_slow: 'Tốc độ nói',
  vision_deviation: 'Hướng mặt',
  filler: 'Từ đệm',
  stt_failed: 'Sự cố',
  system_issue: 'Sự cố',
};

const TIMELINE_TYPE_BADGE_STYLES: Record<string, string> = {
  wpm_fast: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
  wpm_slow: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
  vision_deviation: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
  filler: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
  stt_failed: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
  system_issue: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
};

const SESSION_HISTORY_KEY = 'sic_session_history_v1';

interface StoredSessionSnapshot {
  session_id: string;
  saved_at: number;
  average_wpm: number | null;
  filler_count: number;
  filler_ratio_pct: number | null;
  gaze_contact_percentage: number | null;
}

const formatSec = (seconds: number) =>
  `${Math.floor(seconds / 60)}m ${String(Math.round(seconds % 60)).padStart(2, '0')}s`;

const escapeRegExp = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const renderHighlightedTranscript = (text: string, fillers: string[]) => {
  if (!fillers.length || !text) return text;
  const uniqueFillers = Array.from(new Set(fillers.map((f) => f.trim()).filter(Boolean)));
  if (!uniqueFillers.length) return text;

  const pattern = new RegExp(`(${uniqueFillers.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    const isFiller = uniqueFillers.some((f) => f.toLowerCase() === part.toLowerCase());
    if (!isFiller) return <React.Fragment key={idx}>{part}</React.Fragment>;
    return (
      <mark
        key={idx}
        className="px-1.5 py-0.5 mx-0.5 rounded-md bg-amber-500/20 text-amber-400 border border-amber-500/30 font-semibold not-italic"
      >
        {part}
      </mark>
    );
  });
};

export const V2ExecutiveReport: React.FC<V2ExecutiveReportProps> = ({
  summary,
  hasVisionData,
  questions = [],
  onPracticeAgain,
  onHome,
  onClearData,
}) => {
  const [activeTab, setActiveTab] = useState<ReportTab>('overview');
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');
  const [transcriptFilter, setTranscriptFilter] = useState<TranscriptFilter>('all');
  const [transcriptQuery, setTranscriptQuery] = useState('');
  const [selectedEventIdx, setSelectedEventIdx] = useState<number | null>(null);
  const [selectedSegmentIdx, setSelectedSegmentIdx] = useState<number | null>(null);
  const [expandedHintId, setExpandedHintId] = useState<string | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const transcriptItemRefs = useRef<{ [key: number]: HTMLDivElement | null }>({});
  const timelineItemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Auto-scroll to selected segment when viewing Transcript tab
  useEffect(() => {
    if (activeTab === 'transcript' && selectedSegmentIdx !== null) {
      const timer = window.setTimeout(() => {
        const el = transcriptItemRefs.current[selectedSegmentIdx];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [activeTab, selectedSegmentIdx]);

  // N18: Distinguish true 0 from unmeasured data
  const completeness = summary.data_completeness;
  const hasSpeech = completeness ? completeness.has_speech : summary.transcripts.length > 0 && summary.total_words_count > 0;
  const hasVision = completeness ? completeness.has_vision : hasVisionData && summary.gaze_contact_percentage !== null;
  const sttFailedSegments = completeness?.stt_failed_segments || [];
  const sttFailedCount = completeness?.stt_failed_count ?? sttFailedSegments.length;

  const fillerRatioPct = useMemo(() => {
    if (!hasSpeech || summary.total_words_count <= 0) return null;
    if (summary.fillers.ratio_pct !== undefined && summary.fillers.ratio_pct !== null) {
      return summary.fillers.ratio_pct;
    }
    return Math.round((summary.fillers.total_count / summary.total_words_count) * 1000) / 10;
  }, [hasSpeech, summary]);

  const chartData = useMemo(
    () =>
      summary.transcripts.map((segment) => {
        const startSec = segment.speech_start_sec ?? segment.timestamp;
        const segWpm = segment.wpm != null && segment.wpm > 0 ? segment.wpm : (segment.segment_wpm ?? 0);
        return {
          time: formatSec(startSec),
          wpm: segWpm,
          transcript: segment.transcript,
        };
      }),
    [summary.transcripts]
  );

  // N16: Map timeline events to segments (hide internal alert_suppressed audit rows from user UI)
  const timelineEvents = summary.timeline_events || [];
  const visibleTimelineEvents = useMemo(
    () => timelineEvents.filter((ev) => ev.type !== 'alert_suppressed'),
    [timelineEvents]
  );

  const filteredTimeline = useMemo(() => {
    return visibleTimelineEvents.filter((ev) => {
      if (timelineFilter === 'all') return true;
      if (timelineFilter === 'alerts') return ev.type === 'wpm_fast' || ev.type === 'wpm_slow' || ev.type === 'vision_deviation' || ev.type === 'filler';
      if (timelineFilter === 'issues') return ev.type === 'stt_failed' || ev.type === 'system_issue';
      return true;
    });
  }, [visibleTimelineEvents, timelineFilter]);

  // Interleave transcript segments and failed STT segments chronologically
  type CombinedTranscriptItem =
    | { kind: 'speech'; startSec: number; segment: SpeechSegment; warnings: string[]; linkedEvents: TimelineEvent[] }
    | { kind: 'failed'; startSec: number; failed: SttFailedSegment };

  const combinedTranscripts: CombinedTranscriptItem[] = useMemo(() => {
    const items: CombinedTranscriptItem[] = summary.transcripts.map((seg) => {
      const startSec = seg.speech_start_sec ?? seg.timestamp;
      const endSec = seg.speech_end_sec ?? startSec + seg.duration_sec;
      const warnings: string[] = [];
      const [minWpm, maxWpm] = summary.target_wpm_range;

      if (seg.wpm != null && seg.wpm > maxWpm && seg.word_count >= 4) warnings.push(`Nói nhanh (> ${maxWpm})`);
      else if (seg.wpm != null && seg.wpm > 0 && seg.wpm < minWpm && seg.word_count >= 4) warnings.push(`Nói chậm (< ${minWpm})`);

      const linkedEvents = timelineEvents.filter((ev) => {
        if (ev.related_segment_id && seg.segment_id && ev.related_segment_id === seg.segment_id) {
          return ev.type === 'wpm_fast' || ev.type === 'wpm_slow' || ev.type === 'vision_deviation';
        }
        const evTime = ev.occurred_at_sec ?? ev.time;
        return ev.type === 'vision_deviation' && evTime >= startSec && evTime <= endSec;
      });

      if (linkedEvents.some((ev) => ev.type === 'vision_deviation')) {
        warnings.push('Lệch hướng đầu');
      }

      return { kind: 'speech', startSec, segment: seg, warnings, linkedEvents };
    });

    for (const f of sttFailedSegments) {
      items.push({ kind: 'failed', startSec: f.speech_start_sec, failed: f });
    }

    return items.sort((a, b) => a.startSec - b.startSec);
  }, [summary.transcripts, summary.target_wpm_range, timelineEvents, sttFailedSegments]);

  const transcriptCounts = useMemo(() => {
    let warnings = 0;
    let fillers = 0;
    let failed = 0;
    for (const item of combinedTranscripts) {
      if (item.kind === 'failed') {
        failed += 1;
      } else {
        if (item.warnings.length > 0) warnings += 1;
        if ((item.segment.fillers?.length || 0) > 0) fillers += 1;
      }
    }
    return { all: combinedTranscripts.length, warnings, fillers, failed };
  }, [combinedTranscripts]);

  const filteredTranscripts = useMemo(() => {
    const q = transcriptQuery.trim().toLowerCase();
    return combinedTranscripts.filter((item) => {
      if (transcriptFilter === 'failed' && item.kind !== 'failed') return false;
      if (transcriptFilter === 'warnings' && (item.kind !== 'speech' || item.warnings.length === 0)) return false;
      if (transcriptFilter === 'fillers' && (item.kind !== 'speech' || (item.segment.fillers?.length || 0) === 0)) return false;
      if (q) {
        if (item.kind === 'failed') return false;
        return item.segment.transcript.toLowerCase().includes(q);
      }
      return true;
    });
  }, [combinedTranscripts, transcriptFilter, transcriptQuery]);

  const chartTheme = {
    line: '#3B82F6',
    grid: '#1F2937',
    text: '#94A3B8',
    area: '#2563EB',
    tooltipBg: '#111827',
    tooltipBorder: '#334155',
    tooltipText: '#F1F5F9',
  };

  const tabs: Array<{ id: ReportTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'timeline', label: 'Diễn biến', count: visibleTimelineEvents.length },
    { id: 'transcript', label: 'Bản ghi', count: combinedTranscripts.length },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      setActiveTab(tabs[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  // Completeness notice messages (N18)
  const completenessWarnings: string[] = [];
  if (!hasSpeech) completenessWarnings.push('Chưa ghi nhận được dữ liệu lời nói trong phiên.');
  if (!hasVision) completenessWarnings.push('Không có dữ liệu camera hợp lệ — chỉ số hướng mặt hiển thị là "Không đo được" thay cho 0% hay 100%.');
  if (sttFailedCount > 0) completenessWarnings.push(`Có ${sttFailedCount} đoạn âm thanh không nhận dạng được — chỉ số tốc độ nói chỉ tính trên các đoạn đã chốt.`);

  // Lightweight localStorage progress comparison vs previous session
  const [previousSession, setPreviousSession] = useState<StoredSessionSnapshot | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SESSION_HISTORY_KEY);
      const history: StoredSessionSnapshot[] = raw ? JSON.parse(raw) : [];
      const prev = [...history].reverse().find((h) => h.session_id !== summary.session_id) || null;
      setPreviousSession(prev);

      if (hasSpeech || hasVision) {
        const currentSnap: StoredSessionSnapshot = {
          session_id: summary.session_id,
          saved_at: Date.now(),
          average_wpm: hasSpeech ? summary.average_wpm : null,
          filler_count: summary.fillers.total_count,
          filler_ratio_pct: fillerRatioPct,
          gaze_contact_percentage: hasVision ? summary.gaze_contact_percentage : null,
        };
        const nextHistory = [
          ...history.filter((h) => h.session_id !== summary.session_id),
          currentSnap,
        ].slice(-10);
        window.localStorage.setItem(SESSION_HISTORY_KEY, JSON.stringify(nextHistory));
      }
    } catch {
      // Ignore storage quota/privacy mode errors
    }
  }, [summary.session_id, hasSpeech, hasVision, summary.average_wpm, summary.fillers.total_count, fillerRatioPct, summary.gaze_contact_percentage]);

  // Redundant Coding status badges for KPI cards
  const [minWpm, maxWpm] = summary.target_wpm_range;
  const wpmStatus = useMemo(() => {
    if (!hasSpeech || summary.average_wpm === null) return null;
    if (summary.average_wpm > maxWpm) return { label: '↑ Hơi nhanh', tone: 'bg-amber-500/15 text-amber-400 border-amber-500/35' };
    if (summary.average_wpm < minWpm) return { label: '↓ Hơi chậm', tone: 'bg-sky-500/15 text-sky-400 border-sky-500/35' };
    return { label: '✓ Đạt chuẩn', tone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35' };
  }, [hasSpeech, summary.average_wpm, minWpm, maxWpm]);

  const fillerStatus = useMemo(() => {
    if (fillerRatioPct === null) return null;
    if (fillerRatioPct <= 2) return { label: '✓ Rất ít', tone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35' };
    if (fillerRatioPct <= 5) return { label: 'Cần giảm', tone: 'bg-amber-500/15 text-amber-400 border-amber-500/35' };
    return { label: '⚠ Hơi nhiều', tone: 'bg-rose-500/15 text-rose-400 border-rose-500/35' };
  }, [fillerRatioPct]);

  const gazeStatus = useMemo(() => {
    if (!hasVision || summary.gaze_contact_percentage === null) return null;
    if (summary.gaze_contact_percentage >= 75) return { label: '✓ Ổn định', tone: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35' };
    return { label: 'Cần chú ý', tone: 'bg-amber-500/15 text-amber-400 border-amber-500/35' };
  }, [hasVision, summary.gaze_contact_percentage]);

  // Top 3 Moments needing attention (auto-ranked by WPM deviation, fillers & vision warnings)
  const topMoments = useMemo(() => {
    const scored = combinedTranscripts
      .filter((item): item is Extract<CombinedTranscriptItem, { kind: 'speech' }> => item.kind === 'speech')
      .map((item) => {
        const fillerCount = item.segment.fillers?.length || 0;
        const segWpm = item.segment.wpm ?? 0;
        const wpmExcess = segWpm > maxWpm ? segWpm - maxWpm : 0;
        const wpmDeficit = segWpm > 0 && segWpm < minWpm && item.segment.word_count >= 4 ? minWpm - segWpm : 0;
        const hasVisionWarn = item.warnings.includes('Lệch hướng đầu');
        const score = wpmExcess * 1.2 + wpmDeficit * 0.8 + fillerCount * 22 + (hasVisionWarn ? 25 : 0);
        const speechIdx = summary.transcripts.findIndex((s) => s === item.segment || s.segment_id === item.segment.segment_id);
        return { item, score, fillerCount, speechIdx };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    return scored;
  }, [combinedTranscripts, maxWpm, minWpm, summary.transcripts]);

  return (
    <div className="w-full flex-1 flex flex-col justify-start px-4 sm:px-6 py-4 max-w-6xl mx-auto space-y-4 animate-fade-in select-none">
      {/* 1. EXECUTIVE HERO BANNER (COMPACT & CLEAN) */}
      <div
        style={{ borderColor: 'var(--studio-border)' }}
        className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 pb-3 border-b transition-colors"
      >
        <div className="space-y-0.5">
          <h1
            style={{ color: 'var(--studio-text)' }}
            className="text-2xl sm:text-3xl font-extrabold tracking-tight"
          >
            Báo Cáo Phong Thái Trình Bày
          </h1>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-3">
          <Button
            variant="default"
            size="sm"
            onClick={onPracticeAgain}
            icon={<ArrowLeft size={14} />}
            style={{ backgroundColor: 'var(--studio-accent)' }}
            className="text-white hover:opacity-90 shadow-sm"
          >
            Luyện tập lại
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onHome}
            icon={<Home size={14} />}
            style={{
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text)',
              backgroundColor: 'var(--studio-surface-subtle)',
            }}
          >
            Trang chủ
          </Button>
          {onClearData && (
            <Button
              variant="outline"
              size="sm"
              onClick={onClearData}
              icon={<Trash2 size={14} />}
              style={{
                borderColor: 'rgba(239, 68, 68, 0.4)',
                color: '#EF4444',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
              }}
              className="hover:bg-red-500/20"
              title="Xóa dữ liệu phiên hiện tại và quay về màn hình chính"
            >
              Xóa dữ liệu phiên
            </Button>
          )}
        </div>
      </div>

      {/* 2. N18: DATA COMPLETENESS BANNER (Chỉ hiện khi thiếu dữ liệu hoặc có đoạn STT lỗi) */}
      {completenessWarnings.length > 0 && (
        <div
          role="status"
          style={{
            backgroundColor: 'var(--studio-surface)',
          }}
          className="rounded-2xl border border-amber-500/40 bg-amber-950/15 px-4 py-3 flex items-start gap-3 text-xs"
        >
          <Info size={16} className="text-amber-400 flex-none mt-0.5" />
          <div className="space-y-1">
            <span style={{ color: 'var(--studio-text)' }} className="font-bold block">
              Lưu ý về mức độ đầy đủ của dữ liệu
            </span>
            <ul style={{ color: 'var(--studio-text-secondary)' }} className="space-y-0.5 list-disc list-inside">
              {completenessWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* 3. N18: ACCESSIBLE 3-TAB BAR (Tổng quan / Diễn biến / Bản ghi) */}
      <div
        role="tablist"
        aria-label="Các phần của báo cáo phỏng vấn"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
        className="inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl border self-start"
      >
        {tabs.map((tab, idx) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              role="tab"
              id={`report-tab-${tab.id}`}
              aria-selected={isSelected}
              aria-controls={`report-panel-${tab.id}`}
              tabIndex={isSelected ? 0 : -1}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              style={{
                backgroundColor: isSelected ? 'var(--studio-accent)' : 'transparent',
                color: isSelected ? '#FFFFFF' : 'var(--studio-text-secondary)',
              }}
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 focus-visible:outline-2"
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={cn(
                    "text-[11px] font-['JetBrains_Mono',monospace] px-1.5 py-0.5 rounded-md",
                    isSelected ? 'bg-white/20 text-white' : 'bg-black/20 opacity-80'
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 4. TAB PANEL 1: TỔNG QUAN */}
      {activeTab === 'overview' && (
        <div
          role="tabpanel"
          id="report-panel-overview"
          aria-labelledby="report-tab-overview"
          className="space-y-4 animate-fade-in"
        >
          {/* 4 KEY METRICS WITH REDUNDANT CODING STATUS PILLS */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            {/* Tốc độ WPM */}
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="p-4 rounded-2xl border space-y-1.5 transition-colors"
            >
              <div style={{ color: 'var(--studio-text-secondary)' }} className="flex items-center justify-between gap-1 text-xs">
                <span className="flex items-center gap-1.5 font-medium">
                  <Gauge size={14} style={{ color: 'var(--studio-accent)' }} /> Tốc độ nói
                </span>
                {wpmStatus && (
                  <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap', wpmStatus.tone)}>
                    {wpmStatus.label}
                  </span>
                )}
              </div>
              <div
                style={{ color: 'var(--studio-text)' }}
                className={cn("font-extrabold font-['JetBrains_Mono',monospace]", hasSpeech && summary.average_wpm !== null ? 'text-2xl sm:text-3xl' : 'text-lg pt-1')}
              >
                {hasSpeech && summary.average_wpm !== null ? (
                  <>
                    {summary.average_wpm} <span className="text-xs font-semibold opacity-60">từ/phút</span>
                  </>
                ) : (
                  'Không đo được'
                )}
              </div>
              <span style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] block truncate">
                {hasSpeech ? `Chuẩn: ${summary.target_wpm_range[0]}–${summary.target_wpm_range[1]} từ/phút` : 'Chưa có lời nói'}
              </span>
            </div>

            {/* Từ đệm (% và số lần) */}
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="p-4 rounded-2xl border space-y-1.5 transition-colors"
            >
              <div style={{ color: 'var(--studio-text-secondary)' }} className="flex items-center justify-between gap-1 text-xs">
                <span className="flex items-center gap-1.5 font-medium">
                  <MessageSquare size={14} className="text-amber-500" /> Từ đệm
                </span>
                {fillerStatus && (
                  <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap', fillerStatus.tone)}>
                    {fillerStatus.label}
                  </span>
                )}
              </div>
              <div
                style={{ color: 'var(--studio-text)' }}
                className={cn("font-extrabold font-['JetBrains_Mono',monospace]", fillerRatioPct !== null ? 'text-2xl sm:text-3xl' : 'text-lg pt-1')}
              >
                {fillerRatioPct !== null ? `${fillerRatioPct}%` : 'Không đo được'}
              </div>
              <span style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] block truncate">
                {hasSpeech ? `${summary.fillers.total_count} lần · ${summary.fillers.rate_per_min ?? '—'} từ/phút` : 'Chưa có lời nói'}
              </span>
            </div>

            {/* Thời gian */}
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="p-4 rounded-2xl border space-y-1.5 transition-colors"
            >
              <div style={{ color: 'var(--studio-text-secondary)' }} className="flex items-center justify-between gap-1 text-xs">
                <span className="flex items-center gap-1.5 font-medium">
                  <Clock size={14} className="text-emerald-500" /> Thời gian
                </span>
              </div>
              <div style={{ color: 'var(--studio-text)' }} className="text-2xl sm:text-3xl font-extrabold font-['JetBrains_Mono',monospace]">
                {formatSec(summary.total_duration_sec)}
              </div>
              <span style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] block truncate">
                {summary.total_words_count} từ phát biểu ({formatSec(summary.total_speaking_duration_sec)})
              </span>
            </div>

            {/* Hướng mặt (Camera) */}
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="p-4 rounded-2xl border space-y-1.5 transition-colors"
            >
              <div style={{ color: 'var(--studio-text-secondary)' }} className="flex items-center justify-between gap-1 text-xs">
                <span className="flex items-center gap-1.5 font-medium">
                  <Compass size={14} style={{ color: 'var(--studio-accent)' }} /> Hướng mặt
                </span>
                {gazeStatus && (
                  <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap', gazeStatus.tone)}>
                    {gazeStatus.label}
                  </span>
                )}
              </div>
              <div
                style={{ color: 'var(--studio-text)' }}
                className={cn("font-extrabold font-['JetBrains_Mono',monospace]", hasVision && summary.gaze_contact_percentage !== null ? 'text-2xl sm:text-3xl' : 'text-lg pt-1')}
              >
                {hasVision && summary.gaze_contact_percentage !== null ? `${summary.gaze_contact_percentage}%` : 'Không đo được'}
              </div>
              <span style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] block truncate">
                {hasVision ? 'Tỷ lệ nhìn về phía camera' : 'Chưa có dữ liệu camera'}
              </span>
            </div>
          </div>

          {/* SO SÁNH TIẾN BỘ VỚI PHIÊN TRƯỚC (LocalStorage) */}
          {previousSession && (
            <div
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
              className="px-4 py-2.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <span style={{ color: 'var(--studio-text-secondary)' }} className="font-semibold">
                So với phiên trước:
              </span>
              <div className="flex flex-wrap items-center gap-4 font-['JetBrains_Mono',monospace] text-[11px]">
                {hasSpeech && summary.average_wpm !== null && previousSession.average_wpm !== null && (
                  <span style={{ color: 'var(--studio-text)' }}>
                    Tốc độ: <span className="opacity-60">{previousSession.average_wpm}</span> →{' '}
                    <span className="font-bold">{summary.average_wpm} từ/phút</span>
                  </span>
                )}
                {hasSpeech && (
                  <span style={{ color: 'var(--studio-text)' }}>
                    Từ đệm: <span className="opacity-60">{previousSession.filler_count}</span> →{' '}
                    <span
                      className={cn(
                        'font-bold',
                        summary.fillers.total_count < previousSession.filler_count
                          ? 'text-emerald-400'
                          : summary.fillers.total_count > previousSession.filler_count
                            ? 'text-amber-400'
                            : ''
                      )}
                    >
                      {summary.fillers.total_count} lần
                      {previousSession.filler_count > 0 && summary.fillers.total_count !== previousSession.filler_count && (
                        <> ({summary.fillers.total_count < previousSession.filler_count ? '' : '+'}{Math.round(((summary.fillers.total_count - previousSession.filler_count) / previousSession.filler_count) * 100)}%)</>
                      )}
                    </span>
                  </span>
                )}
                {hasVision && summary.gaze_contact_percentage !== null && previousSession.gaze_contact_percentage !== null && (
                  <span style={{ color: 'var(--studio-text)' }}>
                    Hướng mặt: <span className="opacity-60">{previousSession.gaze_contact_percentage}%</span> →{' '}
                    <span
                      className={cn(
                        'font-bold',
                        summary.gaze_contact_percentage > previousSession.gaze_contact_percentage
                          ? 'text-emerald-400'
                          : summary.gaze_contact_percentage < previousSession.gaze_contact_percentage
                            ? 'text-amber-400'
                            : ''
                      )}
                    >
                      {summary.gaze_contact_percentage}%
                      {summary.gaze_contact_percentage !== previousSession.gaze_contact_percentage && (
                        <> ({summary.gaze_contact_percentage > previousSession.gaze_contact_percentage ? '+' : ''}{Math.round(summary.gaze_contact_percentage - previousSession.gaze_contact_percentage)}%)</>
                      )}
                    </span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* TOP 3 KHOẢNH KHẮC CẦN CHÚ Ý NHẤT */}
          {topMoments.length > 0 && (
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="p-4 rounded-2xl border space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Zap size={15} className="text-amber-500" />
                  <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-bold">
                    {topMoments.length} khoảnh khắc cần chú ý nhất
                  </h3>
                </div>
                <span style={{ color: 'var(--studio-text-muted)' }} className="text-[11px]">
                  Nhấp vào một đoạn để mở trong Bản ghi
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {topMoments.map(({ item, fillerCount, speechIdx }, i) => (
                  <button
                    key={item.segment.segment_id || i}
                    type="button"
                    onClick={() => {
                      if (speechIdx >= 0) setSelectedSegmentIdx(speechIdx);
                      setTranscriptFilter('all');
                      setTranscriptQuery('');
                      setActiveTab('transcript');
                    }}
                    style={{
                      backgroundColor: 'var(--studio-surface-subtle)',
                      borderColor: 'var(--studio-border)',
                    }}
                    className="text-left p-3 rounded-xl border hover:border-[var(--studio-accent)] transition-all space-y-1.5 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-['JetBrains_Mono',monospace]">
                        <span style={{ color: 'var(--studio-accent)' }} className="font-bold">
                          {formatSec(item.startSec)}
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {item.warnings.slice(0, 1).map((w, wIdx) => (
                            <span key={wIdx} className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-semibold">
                              {w}
                            </span>
                          ))}
                          {fillerCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[10px] font-semibold">
                              {fillerCount} từ đệm
                            </span>
                          )}
                        </div>
                      </div>
                      <p style={{ color: 'var(--studio-text)' }} className="text-xs leading-relaxed line-clamp-2">
                        {renderHighlightedTranscript(item.segment.transcript, item.segment.fillers || [])}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* GỢI Ý LUYỆN TẬP & TẦN SUẤT TỪ ĐỆM */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="lg:col-span-7 p-4 rounded-2xl border space-y-2.5"
            >
              <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-semibold">
                Nhận xét & hướng điều chỉnh
              </h3>

              {summary.recommendations.length ? (
                <ul className="space-y-2 text-xs">
                  {summary.recommendations.map((rec, i) => (
                    <li
                      key={i}
                      style={{
                        backgroundColor: 'var(--studio-surface-subtle)',
                        borderColor: 'var(--studio-border)',
                        color: 'var(--studio-text)',
                      }}
                      className="flex items-start gap-2.5 p-3 rounded-xl border leading-relaxed"
                    >
                      <span style={{ color: 'var(--studio-accent)' }} className="font-bold text-sm leading-none">•</span>
                      <span>{rec.replace(/\bWPM\b/g, 'từ/phút')}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs">
                  Chưa có gợi ý bổ sung cho phiên này.
                </p>
              )}
            </div>

            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="lg:col-span-5 p-4 rounded-2xl border space-y-2.5"
            >
              <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-bold">
                Tần suất từ đệm đã dùng
              </h3>
              {!hasSpeech ? (
                <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs">
                  Chưa có dữ liệu lời nói để thống kê từ đệm.
                </p>
              ) : Object.keys(summary.fillers.breakdown).length ? (
                <div className="flex flex-wrap gap-2">
                  {Object.entries(summary.fillers.breakdown).map(([word, count]) => (
                    <span
                      key={word}
                      style={{
                        backgroundColor: 'var(--studio-badge-bg)',
                        borderColor: 'var(--studio-badge-border)',
                        color: 'var(--studio-badge-text)',
                      }}
                      className="text-xs px-3 py-1.5 rounded-xl border font-medium font-['JetBrains_Mono',monospace]"
                    >
                      “{word}”: {count} lần
                    </span>
                  ))}
                </div>
              ) : (
                <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs">
                  Bạn kiểm soát phát biểu rất tốt, không xuất hiện từ đệm ngập ngừng.
                </p>
              )}
            </div>
          </div>

          {/* Reference Key Points per Question (Moved from Live Studio so post-session review stays thorough) */}
          {questions.length > 0 && (
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="p-4 sm:p-5 rounded-2xl border space-y-3"
            >
              <div className="space-y-0.5">
                <h3
                  style={{ color: 'var(--studio-text)' }}
                  className="text-sm font-bold flex items-center gap-2"
                >
                  <Lightbulb size={15} style={{ color: 'var(--studio-badge-text)' }} />
                  Ý chính tham khảo theo câu hỏi
                </h3>
                <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs">
                  Đối chiếu lại các ý chính cần nêu cho từng câu hỏi trong kịch bản vừa luyện tập.
                </p>
              </div>

              <div className="space-y-2">
                {questions.map((q, idx) => {
                  const isOpen = expandedHintId === q.id;
                  return (
                    <div
                      key={q.id}
                      style={{
                        backgroundColor: 'var(--studio-surface-subtle)',
                        borderColor: isOpen ? 'var(--studio-accent)' : 'var(--studio-border)',
                      }}
                      className="rounded-xl border transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedHintId(isOpen ? null : q.id)}
                        aria-expanded={isOpen}
                        className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
                          <span
                            style={{
                              backgroundColor: 'var(--studio-badge-bg)',
                              borderColor: 'var(--studio-badge-border)',
                              color: 'var(--studio-badge-text)',
                            }}
                            className="shrink-0 text-[11px] font-['JetBrains_Mono',monospace] font-semibold px-2 py-0.5 rounded-md border"
                          >
                            Câu {idx + 1}
                          </span>
                          <span style={{ color: 'var(--studio-text)' }} className="text-xs font-semibold truncate">
                            {q.text}
                          </span>
                        </div>
                        <ChevronDown
                          size={15}
                          style={{ color: 'var(--studio-text-muted)' }}
                          className={cn('shrink-0 transition-transform', isOpen && 'rotate-180')}
                        />
                      </button>

                      {isOpen && (
                        <div
                          style={{ borderColor: 'var(--studio-border)' }}
                          className="px-3.5 pb-3 pt-2 border-t space-y-2"
                        >
                          <p style={{ color: 'var(--studio-text-secondary)' }} className="text-xs leading-relaxed">
                            {q.hint}
                          </p>
                          {q.keywords && q.keywords.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {q.keywords.map((kw) => (
                                <span
                                  key={kw}
                                  style={{
                                    backgroundColor: 'var(--studio-surface)',
                                    borderColor: 'var(--studio-border)',
                                    color: 'var(--studio-text-secondary)',
                                  }}
                                  className="text-[10px] px-2 py-0.5 rounded-full border"
                                >
                                  {kw}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. TAB PANEL 2: DIỄN BIẾN (N16 Synchronized Timeline + WPM Chart) */}
      {activeTab === 'timeline' && (
        <div
          role="tabpanel"
          id="report-panel-timeline"
          aria-labelledby="report-tab-timeline"
          className="space-y-6 animate-fade-in"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Biểu đồ WPM (7 Cols) */}
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="lg:col-span-7 p-6 rounded-3xl border space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-semibold">
                    Nhịp độ nói theo thời gian
                  </h3>
                  <p style={{ color: 'var(--studio-text-secondary)' }} className="text-xs">
                    Nhấp vào một điểm trên biểu đồ để xem đoạn phát biểu tương ứng
                  </p>
                </div>
                <span style={{ color: 'var(--studio-text-muted)' }} className="text-xs">
                  Chuẩn: {summary.target_wpm_range[0]}–{summary.target_wpm_range[1]} từ/phút
                </span>
              </div>

              {chartData.length ? (
                <div className="h-64 w-full pt-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={chartData}
                      margin={{ top: 10, right: 16, left: -16, bottom: 0 }}
                      onClick={(e) => {
                        const segIdx = e?.activeTooltipIndex;
                        if (segIdx !== undefined && segIdx !== null) {
                          setSelectedSegmentIdx(segIdx);
                          const seg = summary.transcripts[segIdx];
                          if (seg) {
                            const segStart = seg.speech_start_sec ?? seg.timestamp;
                            const segEnd = seg.speech_end_sec ?? segStart + seg.duration_sec;
                            let evIdx = seg.segment_id
                              ? filteredTimeline.findIndex((ev) => ev.related_segment_id === seg.segment_id)
                              : -1;
                            if (evIdx === -1) {
                              evIdx = filteredTimeline.findIndex((ev) => {
                                const evTime = ev.occurred_at_sec ?? ev.time;
                                return evTime >= segStart - 1 && evTime <= segEnd + 1;
                              });
                            }
                            setSelectedEventIdx(evIdx !== -1 ? evIdx : null);
                            if (evIdx !== -1) {
                              timelineItemRefs.current[evIdx]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                            }
                          } else {
                            setSelectedEventIdx(null);
                          }
                        }
                      }}
                      className="cursor-pointer"
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                      <XAxis dataKey="time" stroke={chartTheme.text} fontSize={11} />
                      <YAxis stroke={chartTheme.text} fontSize={11} domain={[0, 240]} />
                      <Tooltip
                        contentStyle={{
                          background: chartTheme.tooltipBg,
                          border: `1px solid ${chartTheme.tooltipBorder}`,
                          borderRadius: 12,
                          color: chartTheme.tooltipText,
                          fontSize: 12,
                        }}
                      />
                      <ReferenceArea
                        y1={summary.target_wpm_range[0]}
                        y2={summary.target_wpm_range[1]}
                        fill={chartTheme.area}
                        fillOpacity={0.08}
                      />
                      {hasSpeech && summary.average_wpm !== null && (
                        <ReferenceLine
                          y={summary.average_wpm}
                          stroke={chartTheme.line}
                          strokeDasharray="4 4"
                          strokeOpacity={0.65}
                          label={{
                            value: `TB: ${summary.average_wpm} từ/phút`,
                            position: 'insideTopRight',
                            fill: chartTheme.text,
                            fontSize: 11,
                          }}
                        />
                      )}
                      <Line
                        type="monotone"
                        dataKey="wpm"
                        name="Tốc độ (từ/phút)"
                        stroke={chartTheme.line}
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: chartTheme.line }}
                        activeDot={{ r: 7, fill: 'var(--studio-accent)' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div style={{ color: 'var(--studio-text-muted)' }} className="h-48 flex items-center justify-center text-xs">
                  Chưa có dữ liệu lời nói để vẽ biểu đồ.
                </div>
              )}
            </div>

            {/* Synchronized Timeline (5 Cols) */}
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="lg:col-span-5 p-6 rounded-3xl border space-y-4"
            >
              <div className="space-y-2">
                <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-bold">
                  Dòng thời gian sự kiện
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {([
                    { id: 'all', label: 'Tất cả', title: 'Hiển thị mọi sự kiện trong phiên' },
                    { id: 'alerts', label: 'Cảnh báo', title: 'Các mốc tốc độ nói, từ đệm hoặc hướng mặt cần lưu ý' },
                    { id: 'issues', label: 'Sự cố', title: 'Gián đoạn micro, camera hoặc nhận dạng giọng nói' },
                  ] as Array<{ id: TimelineFilter; label: string; title: string }>).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      title={f.title}
                      onClick={() => {
                        setTimelineFilter(f.id);
                        setSelectedEventIdx(null);
                      }}
                      style={{
                        backgroundColor: timelineFilter === f.id ? 'var(--studio-accent)' : 'var(--studio-surface-subtle)',
                        color: timelineFilter === f.id ? '#FFFFFF' : 'var(--studio-text-secondary)',
                        borderColor: 'var(--studio-border)',
                      }}
                      className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all"
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTimeline.length ? (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {filteredTimeline.map((ev, idx) => {
                    const isSelected = selectedEventIdx === idx;
                    const displayTime = ev.occurred_at_sec ?? ev.time;
                    return (
                      <button
                        key={idx}
                        ref={(el) => {
                          timelineItemRefs.current[idx] = el;
                        }}
                        type="button"
                        onClick={() => {
                          if (isSelected) {
                            setSelectedEventIdx(null);
                            setSelectedSegmentIdx(null);
                            return;
                          }
                          setSelectedEventIdx(idx);
                          let segIdx = ev.related_segment_id
                            ? summary.transcripts.findIndex((s) => s.segment_id === ev.related_segment_id)
                            : -1;
                          if (segIdx === -1) {
                            const evTime = ev.occurred_at_sec ?? ev.time;
                            segIdx = summary.transcripts.findIndex((s) => {
                              const start = s.speech_start_sec ?? s.timestamp;
                              const end = s.speech_end_sec ?? start + s.duration_sec;
                              return evTime >= start - 1 && evTime <= end + 1;
                            });
                          }
                          setSelectedSegmentIdx(segIdx !== -1 ? segIdx : null);
                        }}
                        style={{
                          backgroundColor: isSelected ? 'var(--studio-surface-hover)' : 'var(--studio-surface-subtle)',
                          borderColor: isSelected
                            ? 'var(--studio-accent)'
                            : ev.type === 'wpm_fast' || ev.type === 'vision_deviation'
                              ? 'rgba(245, 158, 11, 0.35)'
                              : ev.type === 'stt_failed' || ev.type === 'system_issue'
                                ? 'rgba(244, 63, 94, 0.35)'
                                : 'var(--studio-border)',
                        }}
                        className={cn(
                          'w-full text-left p-3 rounded-xl border transition-all space-y-1',
                          isSelected && 'ring-1 ring-blue-500/40'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-['JetBrains_Mono',monospace]">
                          <span style={{ color: 'var(--studio-accent)' }} className="font-bold">
                            {formatSec(displayTime)}
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold',
                              TIMELINE_TYPE_BADGE_STYLES[ev.type] ??
                                'bg-slate-500/10 text-[var(--studio-text-muted)] border-[var(--studio-border)]'
                            )}
                          >
                            {(ev.type === 'wpm_fast' || ev.type === 'wpm_slow') && <Zap size={10} />}
                            {ev.type === 'vision_deviation' && <Compass size={10} />}
                            {(ev.type === 'stt_failed' || ev.type === 'system_issue') && <AlertTriangle size={10} />}
                            {TIMELINE_TYPE_LABELS[ev.type] ?? 'Ghi nhận'}
                          </span>
                        </div>
                        <p style={{ color: 'var(--studio-text)' }} className="text-xs font-semibold">
                          {ev.label.replace(/\bWPM\b/g, 'từ/phút')}
                        </p>
                        {ev.type === 'wpm_fast' || ev.type === 'wpm_slow' ? (
                          <p style={{ color: 'var(--studio-text-secondary)' }} className="text-[11px] leading-snug">
                            Mức tham khảo: {summary.target_wpm_range[0]}–{summary.target_wpm_range[1]} từ/phút
                          </p>
                        ) : ev.type !== 'filler' && ev.detail ? (
                          <p style={{ color: 'var(--studio-text-secondary)' }} className="text-[11px] leading-snug">
                            {ev.detail.replace(/\bWPM\b/g, 'từ/phút')}
                          </p>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs py-6 text-center">
                  Không có sự kiện nào trong bộ lọc này.
                </p>
              )}
            </div>
          </div>

          {/* Compact Selected Moment Inspector (Replaces duplicated Full Transcript in Timeline tab) */}
          {selectedSegmentIdx !== null && summary.transcripts[selectedSegmentIdx] && (
            <div
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-accent)',
              }}
              className="p-4 rounded-2xl border space-y-2 animate-fade-in"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 font-['JetBrains_Mono',monospace]">
                  <span style={{ color: 'var(--studio-accent)' }} className="font-bold">
                    ĐOẠN ĐANG CHỌN #{selectedSegmentIdx + 1}/{summary.transcripts.length}
                  </span>
                  <span style={{ color: 'var(--studio-text-muted)' }}>
                    · {formatSec(summary.transcripts[selectedSegmentIdx].speech_start_sec ?? summary.transcripts[selectedSegmentIdx].timestamp)} · {summary.transcripts[selectedSegmentIdx].wpm == null ? 'Chưa đo được' : `${summary.transcripts[selectedSegmentIdx].wpm} từ/phút`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSegmentIdx(null);
                    setSelectedEventIdx(null);
                  }}
                  aria-label="Đóng"
                  title="Đóng"
                  style={{ color: 'var(--studio-text-muted)' }}
                  className="p-1 rounded-lg hover:bg-[var(--studio-surface-hover)] hover:text-[var(--studio-text)] transition-colors"
                >
                  <X size={15} />
                </button>
              </div>
              <p style={{ color: 'var(--studio-text)' }} className="text-sm leading-relaxed">
                {renderHighlightedTranscript(
                  summary.transcripts[selectedSegmentIdx].transcript,
                  summary.transcripts[selectedSegmentIdx].fillers || []
                )}
              </p>
              <div
                style={{ borderColor: 'var(--studio-border)' }}
                className="pt-2 border-t flex justify-end"
              >
                <button
                  type="button"
                  onClick={() => {
                    setTranscriptFilter('all');
                    setTranscriptQuery('');
                    setActiveTab('transcript');
                  }}
                  style={{
                    color: 'var(--studio-accent)',
                    borderColor: 'var(--studio-border)',
                    backgroundColor: 'var(--studio-surface-subtle)',
                  }}
                  className="px-3 py-1.5 rounded-lg border text-xs font-semibold hover:opacity-90 transition-opacity"
                >
                  Mở trong Bản ghi đầy đủ →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6. TAB PANEL 3: BẢN GHI (Enhanced Full Transcript with Filters, Search & Inline Fillers) */}
      {activeTab === 'transcript' && (
        <div
          role="tabpanel"
          id="report-panel-transcript"
          aria-labelledby="report-tab-transcript"
          style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
          className="p-5 rounded-3xl border space-y-3.5 animate-fade-in"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { id: 'all', label: `Tất cả (${transcriptCounts.all})` },
                { id: 'warnings', label: `Có cảnh báo (${transcriptCounts.warnings})` },
                { id: 'fillers', label: `Có từ đệm (${transcriptCounts.fillers})` },
                ...(transcriptCounts.failed > 0 ? [{ id: 'failed' as TranscriptFilter, label: `Lỗi nhận dạng (${transcriptCounts.failed})` }] : []),
              ] as Array<{ id: TranscriptFilter; label: string }>).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTranscriptFilter(f.id)}
                  style={{
                    backgroundColor: transcriptFilter === f.id ? 'var(--studio-accent)' : 'var(--studio-surface-subtle)',
                    color: transcriptFilter === f.id ? '#FFFFFF' : 'var(--studio-text-secondary)',
                    borderColor: 'var(--studio-border)',
                  }}
                  className="px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all"
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="search"
                value={transcriptQuery}
                onChange={(e) => setTranscriptQuery(e.target.value)}
                placeholder="Tìm từ khóa trong câu trả lời..."
                style={{
                  backgroundColor: 'var(--studio-surface-subtle)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
                className="w-full md:w-64 px-3 py-1.5 rounded-xl border text-xs outline-none focus:border-[var(--studio-accent)]"
              />
            </div>
          </div>

          {filteredTranscripts.length ? (
            <div className="space-y-2.5 max-h-[54vh] overflow-y-auto pr-1.5">
              {filteredTranscripts.map((item, idx) => {
                if (item.kind === 'failed') {
                  return (
                    <div
                      key={`fail-${idx}`}
                      className="p-3.5 rounded-2xl border border-amber-500/40 bg-amber-950/15 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[11px] font-['JetBrains_Mono',monospace] text-amber-400">
                        <span className="flex items-center gap-1.5 font-bold">
                          <AlertTriangle size={13} />
                          {formatSec(item.failed.speech_start_sec)} → {formatSec(item.failed.speech_end_sec)}
                        </span>
                        <span>CHƯA NHẬN DẠNG ĐƯỢC</span>
                      </div>
                      <p style={{ color: 'var(--studio-text-secondary)' }} className="text-xs">
                        Đoạn âm thanh trong khoảng thời gian này chưa thể chuyển thành văn bản do gián đoạn tạm thời.
                      </p>
                    </div>
                  );
                }

                const { segment, warnings, linkedEvents } = item;
                const startSec = segment.speech_start_sec ?? segment.timestamp;
                const endSec = segment.speech_end_sec ?? startSec + segment.duration_sec;
                const hasWarning = warnings.length > 0;
                const fillerCount = segment.fillers?.length || 0;
                const speechIdx = summary.transcripts.findIndex((s) => s === segment || s.segment_id === segment.segment_id);
                const isSelected = selectedSegmentIdx !== null && speechIdx === selectedSegmentIdx;

                return (
                  <div
                    key={segment.segment_id || idx}
                    ref={(el) => {
                      if (speechIdx >= 0) transcriptItemRefs.current[speechIdx] = el;
                    }}
                    style={{
                      backgroundColor: isSelected ? 'var(--studio-surface-hover)' : 'var(--studio-surface-subtle)',
                      borderColor: isSelected ? 'var(--studio-accent)' : hasWarning ? 'rgba(245, 158, 11, 0.55)' : 'var(--studio-border)',
                      boxShadow: isSelected ? '0 0 16px var(--studio-accent-glow)' : 'none',
                    }}
                    className={cn(
                      "p-3.5 rounded-2xl border space-y-1.5 transition-colors",
                      isSelected && "ring-2 ring-blue-500/50"
                    )}
                  >
                    {/* Header: Time range, WPM, Warning & Filler Badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-['JetBrains_Mono',monospace]">
                      <div className="flex items-center gap-2">
                        {typeof segment.question_index === 'number' && (
                          <span
                            style={{
                              backgroundColor: 'var(--studio-surface)',
                              borderColor: 'var(--studio-border)',
                              color: 'var(--studio-text)',
                            }}
                            className="px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap"
                          >
                            Câu {segment.question_index + 1}
                          </span>
                        )}
                        <span style={{ color: 'var(--studio-text-muted)' }}>
                          {formatSec(startSec)} → {formatSec(endSec)} ({segment.duration_sec}s)
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {warnings.map((w, wIdx) => (
                          <span
                            key={wIdx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-400 border border-amber-500/30 font-semibold"
                          >
                            <Zap size={11} />
                            {w}
                          </span>
                        ))}

                        {fillerCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-500/15 text-sky-400 border border-sky-500/30 font-semibold">
                            {fillerCount} từ đệm
                          </span>
                        )}

                        <span style={{ color: 'var(--studio-accent)' }} className="font-bold">
                          {segment.wpm == null ? 'Chưa đo được' : `${segment.wpm} từ/phút`}
                        </span>
                      </div>
                    </div>

                    {/* Transcript text with inline highlighted fillers */}
                    <p style={{ color: 'var(--studio-text)' }} className="text-xs sm:text-sm leading-relaxed">
                      {renderHighlightedTranscript(segment.transcript, segment.fillers || [])}
                    </p>

                    {/* Linked Warning / Alert Footnote (dedup WPM alerts already shown in header pill) */}
                    {linkedEvents.some((ev) => ev.type !== 'wpm_fast' && ev.type !== 'wpm_slow') && (
                      <div
                        style={{ borderColor: 'var(--studio-border)', color: 'var(--studio-text-secondary)' }}
                        className="pt-2 border-t flex flex-wrap gap-x-4 gap-y-1 text-[11px]"
                      >
                        {linkedEvents
                          .filter((ev) => ev.type !== 'wpm_fast' && ev.type !== 'wpm_slow')
                          .map((ev, eIdx) => (
                            <span key={eIdx} className="inline-flex items-center gap-1 text-amber-400">
                              <ShieldAlert size={12} />
                              Lúc {formatSec(ev.occurred_at_sec ?? ev.time)}: {ev.label.replace(/\bWPM\b/g, 'từ/phút')}
                              {ev.type !== 'filler' && ev.detail && !ev.label.includes(ev.detail)
                                ? ` (${ev.detail.replace(/\bWPM\b/g, 'từ/phút')})`
                                : ''}
                            </span>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs py-6 text-center">
              Không có đoạn bản ghi nào khớp với bộ lọc hiện tại.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
