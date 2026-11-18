import React, { useEffect, useState } from 'react';
import { ArrowLeft, FileText, LoaderCircle, RefreshCw, WifiOff } from 'lucide-react';

interface ReportStatusProps {
  state: 'loading' | 'error';
  message?: string | null;
  canRetry?: boolean;
  hasPartialData?: boolean;
  onRetry?: () => void;
  onViewPartial?: () => void;
  onReturn: () => void;
}

export const ReportStatus: React.FC<ReportStatusProps> = ({
  state,
  message,
  canRetry = false,
  hasPartialData = false,
  onRetry,
  onViewPartial,
  onReturn,
}) => {
  const [waitedSeconds, setWaitedSeconds] = useState(0);

  useEffect(() => {
    if (state !== 'loading') {
      setWaitedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setWaitedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state]);

  const isDelayed = state === 'loading' && waitedSeconds >= 10;

  return (
    <section className="w-full flex-1 flex items-center justify-center px-4 py-12" aria-live="polite">
      <div
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-text)',
        }}
        className="max-w-lg w-full rounded-3xl border p-8 space-y-5 shadow-xl text-center"
      >
        <div className="flex justify-center">
          <div
            style={{
              backgroundColor: 'var(--studio-surface-subtle)',
              borderColor: 'var(--studio-border)',
              color: state === 'loading' ? 'var(--studio-accent)' : '#F43F5E',
            }}
            className="h-14 w-14 rounded-2xl border flex items-center justify-center"
          >
            {state === 'loading' ? <LoaderCircle className="animate-spin" size={26} /> : <WifiOff size={26} />}
          </div>
        </div>

        <div className="space-y-2">
          <span
            style={{
              backgroundColor: 'var(--studio-badge-bg)',
              color: 'var(--studio-badge-text)',
              borderColor: 'var(--studio-badge-border)',
            }}
            className="inline-block text-[11px] font-bold tracking-widest uppercase font-['JetBrains_Mono',monospace] px-3 py-1 rounded-full border"
          >
            TỔNG HỢP BÁO CÁO
          </span>

          <h1 className="text-2xl font-extrabold tracking-tight">
            {state === 'loading'
              ? isDelayed
                ? 'Báo cáo đang xử lý lâu hơn dự kiến'
                : 'Đang tổng hợp báo cáo'
              : 'Chưa nhận được báo cáo hoàn chỉnh'}
          </h1>

          <p style={{ color: 'var(--studio-text-secondary)' }} className="text-sm leading-relaxed">
            {state === 'loading'
              ? isDelayed
                ? `Hệ thống đang xử lý nốt phần lời nói cuối cùng để hoàn thiện báo cáo (đã chờ ${waitedSeconds}s). Dữ liệu đã ghi trước đó vẫn được giữ nguyên.`
                : `Đang tổng hợp dữ liệu giọng nói và phong thái của bạn (đã chờ ${waitedSeconds}s)...`
              : message || 'Kết nối tới máy chủ bị gián đoạn trước khi quá trình tổng hợp kết thúc. Bạn có thể xem lại dữ liệu đã ghi nhận được hoặc bắt đầu phiên mới.'}
          </p>
        </div>

        {state === 'error' && !hasPartialData && (
          <div
            style={{
              backgroundColor: 'var(--studio-surface-subtle)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text-secondary)',
            }}
            className="p-3.5 rounded-2xl border text-xs leading-relaxed"
          >
            Phiên này chưa ghi nhận được dữ liệu lời nói nào để tạo báo cáo tạm thời. Hệ thống không hiển thị số liệu mẫu thay cho kết quả thật.
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {hasPartialData && onViewPartial && (state === 'error' || isDelayed) && (
            <button
              type="button"
              onClick={onViewPartial}
              style={{ backgroundColor: 'var(--studio-accent)' }}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-2 hover:opacity-90 transition-all shadow-sm"
            >
              <FileText size={15} />
              <span>Xem kết quả đã ghi nhận</span>
            </button>
          )}

          {state === 'error' && canRetry && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              style={{
                borderColor: 'var(--studio-border-strong)',
                backgroundColor: 'var(--studio-surface-subtle)',
                color: 'var(--studio-text)',
              }}
              className="px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 hover:opacity-90 transition-all"
            >
              <RefreshCw size={15} />
              <span>Thử tổng hợp lại</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReturn}
            style={{
              borderColor: 'var(--studio-border)',
              backgroundColor: 'var(--studio-surface-subtle)',
              color: 'var(--studio-text-secondary)',
            }}
            className="px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 hover:text-[var(--studio-text)] transition-all"
          >
            <ArrowLeft size={15} />
            <span>Về chọn kịch bản</span>
          </button>
        </div>
      </div>
    </section>
  );
};
