import React from 'react';
import {
  ArrowLeft,
  Award,
  BarChart2,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  FileText,
  Gauge,
  Home,
  MessageSquare,
  Sparkles,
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
import { SessionSummary } from '../../../types';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { useStudioTheme } from '../../../context/ThemeContext';
import { cn } from '../../../utils/cn';

interface V2ExecutiveReportProps {
  summary: SessionSummary;
  hasVisionData: boolean;
  onPracticeAgain: () => void;
  onHome: () => void;
}

export const V2ExecutiveReport: React.FC<V2ExecutiveReportProps> = ({
  summary,
  hasVisionData,
  onPracticeAgain,
  onHome,
}) => {
  const { theme } = useStudioTheme();
  const hasSpeech = summary.transcripts.length > 0;
  const chartData = summary.transcripts.map((segment) => ({
    time: `${Math.round(segment.timestamp)}s`,
    wpm: segment.wpm,
    transcript: segment.transcript,
  }));

  const formatSec = (seconds: number) =>
    `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;

  // Calculate Performance Score (Thang điểm 100 theo tiêu chuẩn HCI & Tuyển dụng)
  const calculateScore = () => {
    let score = 70;
    if (summary.average_wpm >= 110 && summary.average_wpm <= 165) score += 15;
    else if (summary.average_wpm > 90 && summary.average_wpm < 180) score += 8;

    if (summary.fillers.total_count === 0) score += 10;
    else if (summary.fillers.rate_per_min < 2.0) score += 5;

    if (hasVisionData && summary.gaze_contact_percentage >= 70) score += 5;
    return Math.min(100, Math.max(50, score));
  };

  const performanceScore = calculateScore();

  // Recharts styling per theme
  const getChartColors = () => {
    switch (theme) {
      case 'nordic':
        return {
          line: '#0284C7',
          grid: '#E2E8F0',
          text: '#475569',
          area: '#0284C7',
          tooltipBg: '#FFFFFF',
          tooltipBorder: '#CBD5E1',
          tooltipText: '#0F172A',
        };
      case 'warm-editorial':
        return {
          line: '#D4AF37',
          grid: '#3D3228',
          text: '#BDB0A4',
          area: '#D4AF37',
          tooltipBg: '#1E1914',
          tooltipBorder: '#4F3F32',
          tooltipText: '#F7F3EE',
        };
      case 'tokyo-cyber':
        return {
          line: '#10B981',
          grid: 'rgba(16, 185, 129, 0.2)',
          text: '#86EFAC',
          area: '#10B981',
          tooltipBg: '#070E14',
          tooltipBorder: 'rgba(16, 185, 129, 0.4)',
          tooltipText: '#ECFDF5',
        };
      case 'obsidian':
      default:
        return {
          line: '#3B82F6',
          grid: '#1E293B',
          text: '#64748B',
          area: '#2563EB',
          tooltipBg: '#0E1422',
          tooltipBorder: '#1E293B',
          tooltipText: '#E2E8F0',
        };
    }
  };

  const chartTheme = getChartColors();

  return (
    <div className="w-full flex-1 flex flex-col justify-center px-4 sm:px-8 py-8 max-w-6xl mx-auto space-y-8 animate-fade-in select-none">
      {/* 1. EXECUTIVE HERO BANNER (Tối giản, Sang trọng) */}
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
              EXECUTIVE EVALUATION REPORT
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
            Đánh Giá Toàn Diện Năng Lực Phỏng Vấn
          </h1>
          <p
            style={{ color: 'var(--studio-text-secondary)' }}
            className="text-xs max-w-xl"
          >
            Bản phân tích đa phương thức kết hợp Nhận dạng giọng nói tiếng Việt (Gipformer 1.5), Thị giác máy tính (MediaPipe) và Cố vấn AI.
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
        </div>
      </div>

      {/* 2. SCORE & KEY METRICS (Tonal Shift - Không lồng Card) */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {/* Điểm năng lực */}
        <div
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-accent)',
          }}
          className="col-span-2 md:col-span-1 p-5 rounded-2xl border flex flex-col justify-between shadow-lg"
        >
          <span
            style={{ color: 'var(--studio-accent)' }}
            className="text-xs font-bold font-['JetBrains_Mono',monospace] uppercase"
          >
            ĐIỂM NĂNG LỰC
          </span>
          <div
            style={{ color: 'var(--studio-text)' }}
            className="text-4xl sm:text-5xl font-black font-['JetBrains_Mono',monospace] my-2"
          >
            {performanceScore}
            <span style={{ color: 'var(--studio-text-muted)' }} className="text-lg font-normal">/100</span>
          </div>
          <span
            style={{ color: 'var(--studio-accent)' }}
            className="text-[11px] font-semibold"
          >
            {performanceScore >= 85 ? '⭐ Xuất sắc' : performanceScore >= 70 ? '✓ Đạt chuẩn' : '⚠ Cần cải thiện'}
          </span>
        </div>

        {/* Tốc độ WPM */}
        <div
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
          className="p-5 rounded-2xl border space-y-1.5 transition-colors"
        >
          <div
            style={{ color: 'var(--studio-text-secondary)' }}
            className="flex items-center justify-between text-xs"
          >
            <span className="flex items-center gap-1.5">
              <Gauge size={14} style={{ color: 'var(--studio-accent)' }} /> Tốc độ nói
            </span>
            <span className="font-['JetBrains_Mono',monospace] text-[11px]">WPM</span>
          </div>
          <div
            style={{ color: 'var(--studio-text)' }}
            className="text-3xl font-extrabold font-['JetBrains_Mono',monospace]"
          >
            {hasSpeech ? summary.average_wpm : '—'}
          </div>
          <span
            style={{ color: 'var(--studio-text-muted)' }}
            className="text-[11px] block truncate"
          >
            {hasSpeech ? `Chuẩn: ${summary.target_wpm_range[0]}–${summary.target_wpm_range[1]} WPM` : 'Chưa có lời nói'}
          </span>
        </div>

        {/* Từ đệm */}
        <div
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
          className="p-5 rounded-2xl border space-y-1.5 transition-colors"
        >
          <div
            style={{ color: 'var(--studio-text-secondary)' }}
            className="flex items-center justify-between text-xs"
          >
            <span className="flex items-center gap-1.5">
              <MessageSquare size={14} className="text-amber-500" /> Từ đệm
            </span>
            <span className="font-['JetBrains_Mono',monospace] text-[11px]">LẦN</span>
          </div>
          <div
            style={{ color: 'var(--studio-text)' }}
            className="text-3xl font-extrabold font-['JetBrains_Mono',monospace]"
          >
            {hasSpeech ? summary.fillers.total_count : '—'}
          </div>
          <span
            style={{ color: 'var(--studio-text-muted)' }}
            className="text-[11px] block truncate"
          >
            {hasSpeech ? `${summary.fillers.rate_per_min} từ/phút` : 'Không có từ đệm'}
          </span>
        </div>

        {/* Thời gian */}
        <div
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
          className="p-5 rounded-2xl border space-y-1.5 transition-colors"
        >
          <div
            style={{ color: 'var(--studio-text-secondary)' }}
            className="flex items-center justify-between text-xs"
          >
            <span className="flex items-center gap-1.5">
              <Clock size={14} className="text-emerald-500" /> Thời gian
            </span>
            <span className="font-['JetBrains_Mono',monospace] text-[11px]">TỔNG</span>
          </div>
          <div
            style={{ color: 'var(--studio-text)' }}
            className="text-3xl font-extrabold font-['JetBrains_Mono',monospace]"
          >
            {formatSec(summary.total_duration_sec)}
          </div>
          <span
            style={{ color: 'var(--studio-text-muted)' }}
            className="text-[11px] block truncate"
          >
            {summary.total_words_count} từ phát biểu
          </span>
        </div>

        {/* Ánh mắt */}
        <div
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
          className="p-5 rounded-2xl border space-y-1.5 transition-colors"
        >
          <div
            style={{ color: 'var(--studio-text-secondary)' }}
            className="flex items-center justify-between text-xs"
          >
            <span className="flex items-center gap-1.5">
              <Compass size={14} style={{ color: 'var(--studio-accent)' }} /> Ánh mắt
            </span>
            <span className="font-['JetBrains_Mono',monospace] text-[11px]">CAMERA</span>
          </div>
          <div
            style={{ color: 'var(--studio-text)' }}
            className="text-3xl font-extrabold font-['JetBrains_Mono',monospace]"
          >
            {hasVisionData ? `${summary.gaze_contact_percentage}%` : '—'}
          </div>
          <span
            style={{ color: 'var(--studio-text-muted)' }}
            className="text-[11px] block truncate"
          >
            {hasVisionData ? 'MediaPipe Mesh' : 'Chưa có camera'}
          </span>
        </div>
      </div>

      {/* 3. BIỂU ĐỒ & GỢI Ý ĐIỀU CHỈNH (TỶ LỆ VÀNG 7:5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Biểu đồ WPM (7 Cols) */}
        <div
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
          className="lg:col-span-7 p-6 rounded-3xl border space-y-4 transition-colors"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-bold">
                Biểu đồ nhịp độ phát biểu theo thời gian
              </h3>
              <p style={{ color: 'var(--studio-text-secondary)' }} className="text-xs">
                Đo lường sự ổn định của tốc độ nói qua từng câu trả lời
              </p>
            </div>
            <span
              style={{ color: 'var(--studio-accent)' }}
              className="text-[11px] font-['JetBrains_Mono',monospace] font-bold"
            >
              WPM TRACKER
            </span>
          </div>

          {chartData.length ? (
            <div className="h-64 w-full pt-3">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                  <XAxis dataKey="time" stroke={chartTheme.text} fontSize={11} />
                  <YAxis stroke={chartTheme.text} fontSize={11} domain={[60, 220]} />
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
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div
              style={{ color: 'var(--studio-text-muted)' }}
              className="h-48 flex items-center justify-center text-xs"
            >
              Chưa có dữ liệu lời nói để vẽ biểu đồ.
            </div>
          )}
        </div>

        {/* Gợi ý & Từ đệm (5 Cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Gợi ý Tech Lead */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="p-6 rounded-3xl border space-y-3 transition-colors"
          >
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-amber-500" />
              <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-bold">
                Gợi ý từ Chuyên gia Tuyển dụng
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
                    className="flex items-start gap-2.5 p-3 rounded-xl border leading-relaxed"
                  >
                    <span style={{ color: 'var(--studio-accent)' }} className="font-bold text-sm leading-none">•</span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs">
                Buổi phỏng vấn của bạn diễn ra rất nhịp nhàng và đạt chuẩn!
              </p>
            )}
          </div>

          {/* Phân bố từ đệm */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="p-6 rounded-3xl border space-y-3 transition-colors"
          >
            <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-bold">
              Tần suất từ đệm đã dùng
            </h3>
            {Object.keys(summary.fillers.breakdown).length ? (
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
                Bạn kiểm soát phát biểu rất tốt, không xuất hiện từ đệm.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 4. TOÀN BỘ TRANSCRIPT PHIÊN */}
      <div
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
        className="p-6 rounded-3xl border space-y-4 transition-colors"
      >
        <div className="flex items-center gap-2">
          <FileText size={16} style={{ color: 'var(--studio-accent)' }} />
          <h3 style={{ color: 'var(--studio-text)' }} className="text-sm font-bold">
            Toàn bộ lời nói được ghi nhận (Full Transcript)
          </h3>
        </div>

        {summary.transcripts.length ? (
          <div className="space-y-3 max-h-72 overflow-y-auto pr-2">
            {summary.transcripts.map((seg, i) => (
              <div
                key={i}
                style={{
                  backgroundColor: 'var(--studio-surface-subtle)',
                  borderColor: 'var(--studio-border)',
                }}
                className="p-3.5 rounded-2xl border space-y-1 transition-colors"
              >
                <div
                  style={{ color: 'var(--studio-text-muted)' }}
                  className="flex items-center justify-between text-[11px] font-['JetBrains_Mono',monospace]"
                >
                  <span>{formatSec(seg.timestamp)} · {seg.duration_sec}s</span>
                  <span style={{ color: 'var(--studio-accent)' }} className="font-semibold">
                    {seg.wpm} WPM
                  </span>
                </div>
                <p style={{ color: 'var(--studio-text)' }} className="text-xs leading-relaxed">
                  {seg.transcript}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs">
            Chưa ghi nhận bản gõ lời nói nào trong phiên này.
          </p>
        )}
      </div>
    </div>
  );
};
