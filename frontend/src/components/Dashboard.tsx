import React from 'react';
import {
  Award,
  CheckCircle,
  Clock,
  Eye,
  FileText,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Volume2,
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
import { SessionSummary } from '../types';

interface DashboardProps {
  summary: SessionSummary;
  onReset: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ summary, onReset }) => {
  // Prepare chart data from transcripts
  const chartData = summary.transcripts.map((t, idx) => ({
    time: `${Math.round(t.timestamp)}s`,
    timestamp: t.timestamp,
    wpm: t.wpm,
    fillersCount: t.fillers ? t.fillers.length : 0,
    snippet: t.transcript.slice(0, 30) + '...',
  }));

  const formatSec = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.round(secs % 60);
    return `${m}m ${s}s`;
  };

  // Helper to highlight filler words in transcript
  const renderHighlightedTranscript = (text: string, fillersFound: string[] = []) => {
    if (!fillersFound || fillersFound.length === 0) return text;
    const regex = new RegExp(`\\b(${fillersFound.join('|')})\\b`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, i) => {
      const isFiller = fillersFound.some((f) => f.toLowerCase() === part.toLowerCase());
      return isFiller ? (
        <span
          key={i}
          className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30"
        >
          {part}
        </span>
      ) : (
        part
      );
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-indigo-900/60 via-slate-900 to-slate-900 border border-indigo-500/30 shadow-2xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-indigo-400 text-xs font-bold uppercase tracking-wider">
            <Award className="w-4 h-4" />
            <span>Báo cáo tổng kết phỏng vấn</span>
            <span className="text-slate-400 font-normal">• Phiên {summary.session_id}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
            Kết quả Đánh giá Đa phương thức
          </h1>
          <p className="text-xs md:text-sm text-slate-400">
            Tổng hợp dữ liệu giọng nói, tốc độ phát ngôn và độ tập trung ánh mắt từ phiên luyện tập.
          </p>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-indigo-600/25 transition-all shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Luyện tập phiên mới</span>
        </button>
      </div>

      {/* 4 Core Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: WPM */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tốc độ nói trung bình</span>
            <Volume2 className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white font-mono">{summary.average_wpm}</span>
            <span className="text-xs text-slate-400">WPM</span>
          </div>
          <div className="text-[11px] text-slate-400">
            Khoảng chuẩn tham khảo: 110 - 165 WPM
          </div>
        </div>

        {/* Card 2: Eye Contact */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Hướng mắt về camera</span>
            <Eye className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white font-mono">
              {summary.gaze_contact_percentage}%
            </span>
            <span className="text-xs text-slate-400">thời lượng</span>
          </div>
          <div className="text-[11px] text-slate-400">
            Ước lượng qua góc Yaw / Pitch
          </div>
        </div>

        {/* Card 3: Fillers */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tổng số từ đệm</span>
            <MessageSquare className="w-4 h-4 text-amber-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white font-mono">
              {summary.fillers.total_count}
            </span>
            <span className="text-xs text-slate-400">
              ({summary.fillers.rate_per_min} từ/phút)
            </span>
          </div>
          <div className="text-[11px] text-slate-400">
            {summary.fillers.total_count <= 3 ? 'Mức độ rất tốt' : 'Cần chú ý tiết chế'}
          </div>
        </div>

        {/* Card 4: Duration */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Thời lượng buổi nói</span>
            <Clock className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white font-mono">
              {formatSec(summary.total_duration_sec)}
            </span>
          </div>
          <div className="text-[11px] text-slate-400">
            Nói thực tế: {formatSec(summary.total_speaking_duration_sec)} ({summary.total_words_count} từ)
          </div>
        </div>
      </div>

      {/* Timeline Chart */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-white">Biến thiên Tốc độ nói (WPM Timeline)</h3>
            <p className="text-xs text-slate-400">
              Biểu diễn tốc độ nói theo từng mốc phát ngôn trong buổi phỏng vấn.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5 text-indigo-400">
              <span className="w-3 h-0.5 bg-indigo-500 rounded-full" />
              <span>Tốc độ WPM</span>
            </div>
            <div className="flex items-center gap-1.5 text-emerald-400">
              <span className="w-3 h-2 bg-emerald-500/20 border border-emerald-500/40 rounded-sm" />
              <span>Khoảng mục tiêu (110 - 165)</span>
            </div>
          </div>
        </div>

        <div className="h-64 w-full">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                <YAxis domain={[40, 220]} stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
                />
                <ReferenceArea y1={110} y2={165} fill="#10b981" fillOpacity={0.07} />
                <Line
                  type="monotone"
                  dataKey="wpm"
                  stroke="#6366f1"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#6366f1', strokeWidth: 1, stroke: '#ffffff' }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-slate-500 text-xs italic">
              Chưa có đủ đoạn phát ngôn để dựng biểu đồ WPM.
            </div>
          )}
        </div>
      </div>

      {/* Two Column Section: Actionable Recommendations & Filler Word Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Personalized Suggestions */}
        <div className="lg:col-span-7 p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-indigo-400 font-bold text-sm">
            <Sparkles className="w-4 h-4" />
            <span>Gợi ý cải thiện kỹ năng giao tiếp</span>
          </div>

          <div className="space-y-3">
            {summary.recommendations.map((rec, i) => (
              <div
                key={i}
                className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/80 flex items-start gap-3 text-xs md:text-sm text-slate-300 leading-relaxed"
              >
                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{rec}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Filler Word Breakdown */}
        <div className="lg:col-span-5 p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
            <MessageSquare className="w-4 h-4" />
            <span>Phân bố các từ đệm bắt được</span>
          </div>

          {Object.keys(summary.fillers.breakdown).length > 0 ? (
            <div className="space-y-2.5">
              {Object.entries(summary.fillers.breakdown).map(([word, count]) => (
                <div
                  key={word}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs"
                >
                  <span className="font-semibold text-amber-300">"{word}"</span>
                  <span className="font-mono px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
                    {count} lần
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-950/40 text-center text-xs text-slate-500 italic">
              Tuyệt vời! Không phát hiện từ đệm ngập ngừng nào trong buổi nói.
            </div>
          )}
        </div>
      </div>

      {/* Transcript with Highlighted Fillers */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-lg space-y-4">
        <div className="flex items-center gap-2 text-slate-300 font-bold text-sm">
          <FileText className="w-4 h-4 text-indigo-400" />
          <span>Toàn văn bản ghi âm (Transcript có highlight từ đệm)</span>
        </div>

        <div className="max-h-72 overflow-y-auto space-y-3 pr-2">
          {summary.transcripts.map((t, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs md:text-sm space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Đoạn #{idx + 1} • [{t.timestamp}s] ({t.duration_sec}s)</span>
                <span className="font-mono text-indigo-400 font-semibold">{t.wpm} WPM</span>
              </div>
              <div className="text-slate-200 leading-relaxed">
                {renderHighlightedTranscript(t.transcript, t.fillers)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
