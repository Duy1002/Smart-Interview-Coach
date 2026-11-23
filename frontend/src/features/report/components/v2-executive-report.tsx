import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Compass,
  FileText,
  Gauge,
  Home,
  Info,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  Trash2,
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
} from 'recharts';
import { SessionSummary, SpeechSegment, SttFailedSegment, TimelineEvent } from '../../../types';
import { Button } from '../../../components/ui/button';
import { useStudioTheme } from '../../../context/ThemeContext';
import { cn } from '../../../utils/cn';

interface V2ExecutiveReportProps {
  summary: SessionSummary;
  hasVisionData: boolean;
  onPracticeAgain: () => void;
  onHome: () => void;
  onClearData?: () => void;
}

type ReportTab = 'overview' | 'timeline' | 'transcript';
type TimelineFilter = 'all' | 'alerts' | 'suppressed' | 'issues';
type TranscriptFilter = 'all' | 'warnings' | 'fillers' | 'failed';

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
  onPracticeAgain,
  onHome,
  onClearData,
}) => {
  const { theme } = useStudioTheme();
  const [activeTab, setActiveTab] = useState<ReportTab>('overview');
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');
  const [transcriptFilter, setTranscriptFilter] = useState<TranscriptFilter>('all');
  const [selectedEventIdx, setSelectedEventIdx] = useState<number | null>(null);
  const [selectedSegmentIdx, setSelectedSegmentIdx] = useState<number | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const transcriptItemRefs = useRef<{ [key: number]: HTMLDivElement | null }>({});

  // Auto-scroll to selected segment when chosen from chart or timeline
  useEffect(() => {
    if (selectedSegmentIdx !== null) {
      const el = transcriptItemRefs.current[selectedSegmentIdx];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [selectedSegmentIdx]);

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
        return {
          time: formatSec(startSec),
          wpm: segment.wpm,
          transcript: segment.transcript,
        };
      }),
    [summary.transcripts]
  );

  // N16: Map timeline events to segments for linked inspection & transcript warnings
  const timelineEvents = summary.timeline_events || [];

  const filteredTimeline = useMemo(() => {
    return timelineEvents.filter((ev) => {
      if (timelineFilter === 'all') return true;
      if (timelineFilter === 'alerts') return ev.type === 'wpm_fast' || ev.type === 'wpm_slow' || ev.type === 'vision_deviation' || ev.type === 'filler';
      if (timelineFilter === 'suppressed') return ev.type === 'alert_suppressed';
      if (timelineFilter === 'issues') return ev.type === 'stt_failed' || ev.type === 'system_issue';
      return true;
    });
  }, [timelineEvents, timelineFilter]);

  const selectedEvent: TimelineEvent | null =
    selectedEventIdx !== null && filteredTimeline[selectedEventIdx]
      ? filteredTimeline[selectedEventIdx]
      : null;

  const linkedSegmentForSelectedEvent: SpeechSegment | null = useMemo(() => {
    if (!selectedEvent) return null;
    if (selectedEvent.related_segment_id) {
      const byId = summary.transcripts.find((s) => s.segment_id === selectedEvent.related_segment_id);
      if (byId) return byId;
    }
    const evTime = selectedEvent.occurred_at_sec ?? selectedEvent.time;
    return (
      summary.transcripts.find((s) => {
        const start = s.speech_start_sec ?? s.timestamp;
        const end = s.speech_end_sec ?? start + s.duration_sec;
        return evTime >= start - 1 && evTime <= end + 1;
      }) || null
    );
  }, [selectedEvent, summary.transcripts]);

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

      if (seg.wpm > maxWpm) warnings.push(`Nói nhanh (${seg.wpm} WPM > ${maxWpm})`);
      else if (seg.wpm > 0 && seg.wpm < minWpm && seg.word_count >= 4) warnings.push(`Nói chậm (${seg.wpm} WPM < ${minWpm})`);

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

  const filteredTranscripts = useMemo(() => {
    return combinedTranscripts.filter((item) => {
      if (transcriptFilter === 'all') return true;
      if (transcriptFilter === 'failed') return item.kind === 'failed';
      if (item.kind !== 'speech') return false;
      if (transcriptFilter === 'warnings') return item.warnings.length > 0;
      if (transcriptFilter === 'fillers') return (item.segment.fillers?.length || 0) > 0;
      return true;
    });
  }, [combinedTranscripts, transcriptFilter]);

  const getChartColors = () => {
    switch (theme) {
      case 'nordic':
        return { line: '#0284C7', grid: '#E2E8F0', text: '#475569', area: '#0284C7', tooltipBg: '#FFFFFF', tooltipBorder: '#CBD5E1', tooltipText: '#0F172A' };
      case 'warm-editorial':
        return { line: '#D4AF37', grid: '#3D3228', text: '#BDB0A4', area: '#D4AF37', tooltipBg: '#1E1914', tooltipBorder: '#4F3F32', tooltipText: '#F7F3EE' };
      case 'tokyo-cyber':
        return { line: '#10B981', grid: 'rgba(16, 185, 129, 0.2)', text: '#86EFAC', area: '#10B981', tooltipBg: '#070E14', tooltipBorder: 'rgba(16, 185, 129, 0.4)', tooltipText: '#ECFDF5' };
      case 'obsidian':
      default:
        return { line: '#3B82F6', grid: '#1E293B', text: '#64748B', area: '#2563EB', tooltipBg: '#0E1422', tooltipBorder: '#1E293B', tooltipText: '#E2E8F0' };
    }
  };

  const chartTheme = getChartColors();

  const tabs: Array<{ id: ReportTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Tổng quan' },
    { id: 'timeline', label: 'Diễn biến', count: timelineEvents.length },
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
  if (sttFailedCount > 0) completenessWarnings.push(`Có ${sttFailedCount} đoạn âm thanh không nhận dạng được — chỉ số WPM chỉ tính trên các đoạn đã chốt.`);

  return (
    <div className="w-full flex-1 flex flex-col justify-start px-4 sm:px-8 py-8 max-w-6xl mx-auto space-y-6 animate-fade-in select-none">
      {/* 1. EXECUTIVE HERO BANNER (Giữ nguyên pattern V2) */}
      <div
        style={{ borderColor: 'var(--studio-border)' }}
        className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-6 border-b transition-colors"
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span
              style={{
                backgroundColor: 'var(--studio-badge-bg)',
                color: 'var(--studio-badge-text)',
                borderColor: 'var(--studio-badge-border)',
              }}
              className="text-[11px] font-bold tracking-widest uppercase font-['JetBrains_Mono',monospace] px-3 py-1 rounded-full border"
            >
              PRACTICE SESSION SUMMARY
            </span>
            <span
              style={{ color: 'var(--studio-text-muted)' }}
              className="text-xs font-['JetBrains_Mono',monospace]"
            >
              #{summary.session_id}
            </span>
          </div>
          <h1
            style={{ color: 'var(--studio-text)' }}
            className="text-3xl sm:text-4xl font-extrabold tracking-tight"
          >
            Báo Cáo Phân Tích Phong Thái Trình Bày
          </h1>
          <p
            style={{ color: 'var(--studio-text-secondary)' }}
            className="text-xs max-w-xl"
          >
            Phản hồi khách quan về nhịp điệu phát âm, kiểm soát từ đệm và hướng tương tác camera, giúp bạn tự quan sát và hoàn thiện phong thái giao tiếp.
          </p>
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
          className="space-y-6 animate-fade-in"
        >
          {/* 4 KEY METRICS */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {/* Tốc độ WPM */}
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="p-5 rounded-2xl border space-y-1.5 transition-colors"
            >
              <div style={{ color: 'var(--studio-text-secondary)' }} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5">
                  <Gauge size={14} style={{ color: 'var(--studio-accent)' }} /> Tốc độ nói
                </span>
                <span className="font-['JetBrains_Mono',monospace] text-[11px]">WPM</span>
              </div>
              <div
                style={{ color: 'var(--studio-text)' }}
                className={cn("font-extrabold font-['JetBrains_Mono',monospace]", hasSpeech && summary.average_wpm !== null ? 'text-3xl' : 'text-lg pt-1')}
              >
                {hasSpeech && summary.average_wpm !== null ? summary.average_wpm : 'Không đo được'}
              </div>
              <span style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] block truncate">
                {hasSpeech ? `Chuẩn: ${summary.target_wpm_range[0]}–${summary.target_wpm_range[1]} WPM` : 'Chưa có lời nói'}
              </span>
            </div>

            {/* Từ đệm (% và số lần) */}
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="p-5 rounded-2xl border space-y-1.5 transition-colors"
            >
              <div style={{ color: 'var(--studio-text-secondary)' }} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5">
                  <MessageSquare size={14} className="text-amber-500" /> Từ đệm
                </span>
                <span className="font-['JetBrains_Mono',monospace] text-[11px]">TỈ LỆ</span>
              </div>
              <div
                style={{ color: 'var(--studio-text)' }}
                className={cn("font-extrabold font-['JetBrains_Mono',monospace]", fillerRatioPct !== null ? 'text-3xl' : 'text-lg pt-1')}
              >
                {fillerRatioPct !== null ? `${fillerRatioPct}%` : 'Không đo được'}
              </div>
              <span style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] block truncate">
                {hasSpeech ? `${summary.fillers.total_count} lần · ${summary.fillers.rate_per_min} từ/phút` : 'Chưa có lời nói'}
              </span>
            </div>

            {/* Thời gian */}
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="p-5 rounded-2xl border space-y-1.5 transition-colors"
            >
              <div style={{ color: 'var(--studio-text-secondary)' }} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5">
                  <Clock size={14} className="text-emerald-500" /> Thời gian
                </span>
                <span className="font-['JetBrains_Mono',monospace] text-[11px]">PHIÊN</span>
              </div>
              <div style={{ color: 'var(--studio-text)' }} className="text-3xl font-extrabold font-['JetBrains_Mono',monospace]">
                {formatSec(summary.total_duration_sec)}
              </div>
              <span style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] block truncate">
                {summary.total_words_count} từ phát biểu ({formatSec(summary.total_speaking_duration_sec)})
              </span>
            </div>

            {/* Hướng mặt (Camera) */}
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="p-5 rounded-2xl border space-y-1.5 transition-colors"
            >
              <div style={{ color: 'var(--studio-text-secondary)' }} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5">
                  <Compass size={14} style={{ color: 'var(--studio-accent)' }} /> Hướng mặt
                </span>
                <span className="font-['JetBrains_Mono',monospace] text-[11px]">HEAD POSE</span>
              </div>
              <div
                style={{ color: 'var(--studio-text)' }}
                className={cn("font-extrabold font-['JetBrains_Mono',monospace]", hasVision && summary.gaze_contact_percentage !== null ? 'text-3xl' : 'text-lg pt-1')}
              >
                {hasVision && summary.gaze_contact_percentage !== null ? `${summary.gaze_contact_percentage}%` : 'Không đo được'}
              </div>
              <span style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] block truncate">
                {hasVision ? 'Ước lượng góc đầu MediaPipe' : 'Chưa có dữ liệu camera'}
              </span>
            </div>
          </div>

          {/* GỢI Ý LUYỆN TẬP & TẦN SUẤT TỪ ĐỆM */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div
              style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
              className="lg:col-span-7 p-6 rounded-3xl border space-y-3"
            >
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-amber-500" />
                <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-bold">
                  Gợi ý cải thiện phong thái trình bày
                </h3>
              </div>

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
                      className="flex items-start gap-2.5 p-3.5 rounded-xl border leading-relaxed"
                    >
                      <span style={{ color: 'var(--studio-accent)' }} className="font-bold text-sm leading-none">•</span>
                      <span>{rec}</span>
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
              className="lg:col-span-5 p-6 rounded-3xl border space-y-3"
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
                  <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-bold">
                    Biểu đồ nhịp độ phát biểu theo thời gian thực
                  </h3>
                  <p style={{ color: 'var(--studio-text-secondary)' }} className="text-xs">
                    Nhấp vào một điểm trên đường biểu đồ để cuộn tới và xem lời nói tương ứng
                  </p>
                </div>
                <span style={{ color: 'var(--studio-accent)' }} className="text-[11px] font-['JetBrains_Mono',monospace] font-bold">
                  WPM TRACKER
                </span>
              </div>

              {chartData.length ? (
                <div className="h-64 w-full pt-3">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={chartData}
                      margin={{ top: 10, right: 16, left: -16, bottom: 0 }}
                      onClick={(e) => {
                        if (e && e.activeTooltipIndex !== undefined && e.activeTooltipIndex !== null) {
                          setSelectedSegmentIdx(e.activeTooltipIndex);
                        }
                      }}
                      className="cursor-pointer"
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                      <XAxis dataKey="time" stroke={chartTheme.text} fontSize={11} />
                      <YAxis stroke={chartTheme.text} fontSize={11} domain={[60, 240]} />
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
                      <Line
                        type="monotone"
                        dataKey="wpm"
                        name="WPM"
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
                  Dòng thời gian sự kiện (Click để xem ngữ cảnh)
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {([
                    { id: 'all', label: 'Tất cả' },
                    { id: 'alerts', label: 'Cảnh báo' },
                    { id: 'suppressed', label: 'Đã chặn' },
                    { id: 'issues', label: 'Sự cố' },
                  ] as Array<{ id: TimelineFilter; label: string }>).map((f) => (
                    <button
                      key={f.id}
                      type="button"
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
                        type="button"
                        onClick={() => {
                          setSelectedEventIdx(isSelected ? null : idx);
                          if (ev.related_segment_id) {
                            const segIdx = summary.transcripts.findIndex((s) => s.segment_id === ev.related_segment_id);
                            if (segIdx !== -1) setSelectedSegmentIdx(segIdx);
                          }
                        }}
                        style={{
                          backgroundColor: isSelected ? 'var(--studio-surface-hover)' : 'var(--studio-surface-subtle)',
                          borderColor: isSelected ? 'var(--studio-accent)' : 'var(--studio-border)',
                        }}
                        className="w-full text-left p-3 rounded-xl border transition-all space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px] font-['JetBrains_Mono',monospace]">
                          <span style={{ color: 'var(--studio-accent)' }} className="font-bold">
                            {formatSec(displayTime)}
                          </span>
                          <span style={{ color: 'var(--studio-text-muted)' }}>{ev.type}</span>
                        </div>
                        <p style={{ color: 'var(--studio-text)' }} className="text-xs font-semibold">
                          {ev.label}
                        </p>
                        <p style={{ color: 'var(--studio-text-secondary)' }} className="text-[11px] leading-snug">
                          {ev.detail}
                        </p>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs py-6 text-center">
                  Không có sự kiện nào trong bộ lọc này.
                </p>
              )}

              {/* Click-to-Inspect Context Box */}
              {selectedEvent && (
                <div
                  style={{
                    backgroundColor: 'var(--studio-surface-subtle)',
                    borderColor: 'var(--studio-accent)',
                  }}
                  className="p-3.5 rounded-xl border space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span style={{ color: 'var(--studio-accent)' }} className="font-bold font-['JetBrains_Mono',monospace] text-[11px]">
                      NGỮ CẢNH LỜI NÓI LIÊN QUAN
                    </span>
                    {selectedEvent.dispatched_at_sec !== undefined && selectedEvent.occurred_at_sec !== undefined && selectedEvent.dispatched_at_sec > selectedEvent.occurred_at_sec && (
                      <span style={{ color: 'var(--studio-text-muted)' }} className="text-[10px] font-['JetBrains_Mono',monospace]">
                        Xử lý xong lúc {formatSec(selectedEvent.dispatched_at_sec)}
                      </span>
                    )}
                  </div>
                  {linkedSegmentForSelectedEvent ? (
                    <p style={{ color: 'var(--studio-text)' }} className="italic leading-relaxed">
                      “{linkedSegmentForSelectedEvent.transcript}”
                    </p>
                  ) : (
                    <p style={{ color: 'var(--studio-text-muted)' }}>
                      Sự kiện này không gắn với đoạn phát biểu cụ thể nào.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Synchronized Full Transcript list under chart & timeline */}
          <div
            style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
            className="p-6 rounded-3xl border space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText size={16} style={{ color: 'var(--studio-accent)' }} />
                <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-bold">
                  Chi tiết đoạn phát biểu (Full Transcript)
                </h3>
              </div>
              {selectedSegmentIdx !== null ? (
                <span className="text-xs px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-400 font-['JetBrains_Mono',monospace] font-semibold border border-blue-500/40">
                  ✓ Đang chọn đoạn #{selectedSegmentIdx + 1}/{summary.transcripts.length}
                </span>
              ) : (
                <span style={{ color: 'var(--studio-text-muted)' }} className="text-xs">
                  Nhấp vào một điểm trên biểu đồ WPM hoặc một sự kiện để tô sáng đoạn phát biểu
                </span>
              )}
            </div>

            <div className="space-y-3">
              {summary.transcripts.length ? (
                summary.transcripts.map((segment, idx) => {
                  const isSelected = selectedSegmentIdx === idx;
                  return (
                    <div
                      key={`${segment.timestamp}-${idx}`}
                      ref={(el) => {
                        transcriptItemRefs.current[idx] = el;
                      }}
                      style={{
                        backgroundColor: isSelected ? 'var(--studio-surface-hover)' : 'var(--studio-surface-subtle)',
                        borderColor: isSelected ? 'var(--studio-accent)' : 'var(--studio-border)',
                        boxShadow: isSelected ? '0 0 16px var(--studio-accent-glow)' : 'none',
                      }}
                      className={cn(
                        "p-4 rounded-2xl border transition-all duration-200",
                        isSelected && "ring-2 ring-blue-500/50"
                      )}
                    >
                      <div className="flex items-center justify-between mb-1.5 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-300 font-['JetBrains_Mono',monospace]">
                            Đoạn #{idx + 1} · {formatSec(segment.timestamp)} ({segment.duration_sec}s)
                          </span>
                          {isSelected && (
                            <span className="text-[10px] bg-blue-500 text-white font-bold px-1.5 py-0.5 rounded font-['JetBrains_Mono',monospace]">
                              ĐANG CHỌN TỪ BIỂU ĐỒ
                            </span>
                          )}
                        </div>
                        <span className="font-['JetBrains_Mono',monospace] text-blue-400 font-bold">
                          {segment.wpm} WPM
                        </span>
                      </div>
                      <p style={{ color: 'var(--studio-text)' }} className="text-sm leading-relaxed">
                        {renderHighlightedTranscript(segment.transcript, segment.fillers || [])}
                      </p>
                    </div>
                  );
                })
              ) : (
                <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs py-4 text-center">
                  Phiên này chưa có đoạn phát biểu nào được ghi nhận.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 6. TAB PANEL 3: BẢN GHI (Enhanced Full Transcript with Warnings & Inline Fillers) */}
      {activeTab === 'transcript' && (
        <div
          role="tabpanel"
          id="report-panel-transcript"
          aria-labelledby="report-tab-transcript"
          style={{ backgroundColor: 'var(--studio-surface)', borderColor: 'var(--studio-border)' }}
          className="p-6 rounded-3xl border space-y-4 animate-fade-in"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileText size={16} style={{ color: 'var(--studio-accent)' }} />
              <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-bold">
                Toàn bộ lời nói & Cảnh báo kèm theo (Full Transcript)
              </h3>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {([
                { id: 'all', label: 'Tất cả' },
                { id: 'warnings', label: 'Có cảnh báo' },
                { id: 'fillers', label: 'Có từ đệm' },
                { id: 'failed', label: 'Lỗi nhận dạng' },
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
                  className="px-3 py-1 rounded-xl border text-xs font-semibold transition-all"
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredTranscripts.length ? (
            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-2">
              {filteredTranscripts.map((item, idx) => {
                if (item.kind === 'failed') {
                  return (
                    <div
                      key={`fail-${idx}`}
                      className="p-4 rounded-2xl border border-amber-500/40 bg-amber-950/15 space-y-1"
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
                    style={{
                      backgroundColor: isSelected ? 'var(--studio-surface-hover)' : 'var(--studio-surface-subtle)',
                      borderColor: isSelected ? 'var(--studio-accent)' : hasWarning ? 'rgba(245, 158, 11, 0.55)' : 'var(--studio-border)',
                      boxShadow: isSelected ? '0 0 16px var(--studio-accent-glow)' : 'none',
                    }}
                    className={cn(
                      "p-4 rounded-2xl border space-y-2 transition-colors",
                      isSelected && "ring-2 ring-blue-500/50"
                    )}
                  >
                    {/* Header: Time range, WPM, Warning & Filler Badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-['JetBrains_Mono',monospace]">
                      <div className="flex items-center gap-2">
                        <span style={{ color: 'var(--studio-text-muted)' }}>
                          {formatSec(startSec)} → {formatSec(endSec)} ({segment.duration_sec}s)
                        </span>
                        {isSelected && (
                          <span className="text-[10px] bg-blue-500 text-white font-bold px-1.5 py-0.5 rounded font-['JetBrains_Mono',monospace]">
                            ĐANG CHỌN TỪ BIỂU ĐỒ
                          </span>
                        )}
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
                          {segment.wpm} WPM
                        </span>
                      </div>
                    </div>

                    {/* Transcript text with inline highlighted fillers */}
                    <p style={{ color: 'var(--studio-text)' }} className="text-xs sm:text-sm leading-relaxed">
                      {renderHighlightedTranscript(segment.transcript, segment.fillers || [])}
                    </p>

                    {/* Linked Warning / Alert Footnote */}
                    {linkedEvents.length > 0 && (
                      <div
                        style={{ borderColor: 'var(--studio-border)', color: 'var(--studio-text-secondary)' }}
                        className="pt-2 border-t flex flex-wrap gap-x-4 gap-y-1 text-[11px]"
                      >
                        {linkedEvents.map((ev, eIdx) => (
                          <span key={eIdx} className="inline-flex items-center gap-1 text-amber-400">
                            <ShieldAlert size={12} />
                            Lúc {formatSec(ev.occurred_at_sec ?? ev.time)}: {ev.label} ({ev.detail})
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
