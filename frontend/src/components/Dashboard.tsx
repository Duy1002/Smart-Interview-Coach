import React from 'react';
import { Award, ArrowLeft, Clock3, Eye, FileText, Home, MessageSquare, Volume2 } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceArea } from 'recharts';
import { SessionSummary } from '../types';

interface DashboardProps { summary: SessionSummary; hasVisionData: boolean; onPracticeAgain: () => void; onHome: () => void; }

export const Dashboard: React.FC<DashboardProps> = ({ summary, hasVisionData, onPracticeAgain, onHome }) => {
  const hasSpeech = summary.transcripts.length > 0;
  const chartData = summary.transcripts.map((segment) => ({
    time: `${Math.round(segment.timestamp)}s`, wpm: segment.wpm, transcript: segment.transcript,
  }));
  const formatSec = (seconds: number) => `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
  const events = [...summary.timeline_events].sort((a, b) => a.time - b.time);

  return (
    <section className="report-page reveal">
      <header className="surface-card report-hero">
        <div><span className="section-kicker"><Award size={13} /> SESSION COMPLETE</span><h1>Báo cáo luyện tập</h1><p>Kết quả thật do backend tổng hợp khi kết thúc phiên.</p></div>
        <div className="report-hero-actions"><span className="report-id">SESSION · {summary.session_id}</span><button type="button" onClick={onPracticeAgain} className="quiet-button"><ArrowLeft size={14} /> Luyện tập lại</button><button type="button" onClick={onHome} className="quiet-button"><Home size={14} /> Trang chủ</button></div>
      </header>

      <div className="report-grid">
        <article className="report-stat"><span><Volume2 size={13} /> Tốc độ nói trung bình</span><strong>{hasSpeech ? summary.average_wpm : '—'}{hasSpeech && <small> WPM</small>}</strong><small>{hasSpeech ? `Mục tiêu ${summary.target_wpm_range[0]}–${summary.target_wpm_range[1]} WPM` : 'Chưa có transcript từ backend'}</small></article>
        <article className="report-stat"><span><MessageSquare size={13} /> Từ đệm nhận dạng</span><strong>{hasSpeech ? summary.fillers.total_count : '—'}</strong><small>{hasSpeech ? `${summary.fillers.rate_per_min} từ/phút` : 'Chưa có dữ liệu lời nói'}</small></article>
        <article className="report-stat"><span><Clock3 size={13} /> Thời lượng phiên</span><strong>{formatSec(summary.total_duration_sec)}</strong><small>{summary.total_words_count} từ được nhận dạng</small></article>
        <article className="report-stat"><span><Eye size={13} /> Hướng về camera</span><strong>{hasVisionData ? `${summary.gaze_contact_percentage}%` : '—'}</strong><small>{hasVisionData ? 'Giá trị backend trả về' : 'Chưa có dữ liệu camera trong phiên'}</small></article>
      </div>

      <div className="report-columns">
        <article className="report-card"><h2>Nhịp độ nói theo thời gian</h2>
          {chartData.length ? <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><LineChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#282725" /><XAxis dataKey="time" stroke="#77746d" fontSize={9} /><YAxis stroke="#77746d" fontSize={9} /><Tooltip contentStyle={{ background: '#111', border: '1px solid #39352d', borderRadius: 9, color: '#eee' }} labelStyle={{ color: '#cbb37f' }} /><ReferenceArea y1={summary.target_wpm_range[0]} y2={summary.target_wpm_range[1]} fill="#b99b61" fillOpacity={0.08} /><Line type="monotone" dataKey="wpm" name="WPM" stroke="#c5a96f" strokeWidth={2} dot={{ r: 3, fill: '#c5a96f' }} /></LineChart></ResponsiveContainer></div> : <div className="empty-report">Chưa có transcript để vẽ biểu đồ. Không thay bằng dữ liệu mẫu.</div>}
        </article>
        <article className="report-card"><h2>Dòng sự kiện phiên</h2>
          {events.length ? <div className="report-timeline">{events.map((event, index) => <div className="timeline-item" key={`${event.time}-${index}`}><time>{formatSec(event.time)}</time><i /><div><strong>{event.label}</strong><p>{event.detail}</p></div></div>)}</div> : <div className="empty-report">Backend không ghi nhận sự kiện timeline trong báo cáo này.</div>}
        </article>
      </div>

      <div className="report-columns">
        <article className="report-card"><h2>Gợi ý cải thiện</h2>{summary.recommendations.length ? <ul className="report-list">{summary.recommendations.map((item, index) => <li key={index}>{item}</li>)}</ul> : <div className="empty-report">Không có gợi ý trong phản hồi backend.</div>}</article>
        <article className="report-card"><h2>Phân bố từ đệm</h2>{Object.keys(summary.fillers.breakdown).length ? <ul className="report-list">{Object.entries(summary.fillers.breakdown).map(([word, count]) => <li key={word}><strong>“{word}”</strong><span>{count} lần</span></li>)}</ul> : <div className="empty-report">{hasSpeech ? 'Không có từ đệm trong transcript.' : 'Chưa có dữ liệu lời nói để đánh giá.'}</div>}</article>
      </div>

      <article className="report-card"><h2><FileText size={14} /> Transcript từ backend</h2>{summary.transcripts.length ? <div className="report-transcript">{summary.transcripts.map((segment, index) => <div className="transcript-entry" key={`${segment.timestamp}-${index}`}><div><span>{formatSec(segment.timestamp)} · {segment.duration_sec}s</span><strong>{segment.wpm} WPM</strong></div><p>{segment.transcript}</p></div>)}</div> : <div className="empty-report">Phiên này không có transcript được backend trả về.</div>}<p className="metric-caveat">{hasVisionData ? 'Đã gửi dữ liệu hướng mặt trong phiên. Backend hiện không trả kèm số frame đã xử lý nên tỷ lệ được hiển thị theo giá trị tổng kết backend.' : 'Không ghi nhận dữ liệu hướng mặt được gửi trong phiên; chỉ số camera được để trống thay vì hiển thị giá trị mặc định.'}</p></article>
    </section>
  );
};
