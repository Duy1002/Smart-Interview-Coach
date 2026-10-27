import React from 'react';
import { ArrowLeft, LoaderCircle, RefreshCw, WifiOff } from 'lucide-react';

interface ReportStatusProps {
  state: 'loading' | 'error';
  message?: string | null;
  canRetry?: boolean;
  onRetry?: () => void;
  onReturn: () => void;
}

export const ReportStatus: React.FC<ReportStatusProps> = ({ state, message, canRetry = false, onRetry, onReturn }) => (
  <section className="report-page reveal" aria-live="polite">
    <div className="surface-card report-status-card">
      <div className="report-status-icon">{state === 'loading' ? <LoaderCircle className="spin" size={24} /> : <WifiOff size={24} />}</div>
      <span className="section-kicker">SESSION REPORT</span>
      <h1>{state === 'loading' ? 'Đang tổng hợp báo cáo' : 'Không nhận được báo cáo phiên này'}</h1>
      <p>{state === 'loading' ? 'Đang chờ session_summary từ backend qua WebSocket. Báo cáo chỉ hiển thị khi nhận được dữ liệu thật.' : message || 'Kết nối đã kết thúc trước khi backend gửi báo cáo.'}</p>
      {state === 'error' && <div className="report-limitation">Backend hiện chưa có REST endpoint để tải lại report hoặc khôi phục phiên đã kết thúc. Không hiển thị số liệu mẫu thay cho kết quả thật.</div>}
      <div className="report-status-actions">
        {state === 'error' && canRetry && onRetry && <button className="quiet-button" type="button" onClick={onRetry}><RefreshCw size={15} /> Gửi lại yêu cầu tổng kết</button>}
        <button className="quiet-button" type="button" onClick={onReturn}><ArrowLeft size={15} /> Về chọn kịch bản</button>
      </div>
    </div>
  </section>
);
