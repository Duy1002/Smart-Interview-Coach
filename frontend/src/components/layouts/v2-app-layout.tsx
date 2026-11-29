import React from 'react';
import { ArrowLeft, Mic } from 'lucide-react';

interface V2AppLayoutProps {
  children: React.ReactNode;
  uiVersion: 'v1' | 'v2';
  onSwitchUiVersion: (version: 'v1' | 'v2') => void;
  currentScreen: 'welcome' | 'setup' | 'session' | 'report-loading' | 'report-error' | 'dashboard';
  onNavigateHome?: () => void;
  onNavigateBack?: () => void;
}

export const V2AppLayout: React.FC<V2AppLayoutProps> = ({
  children,
  uiVersion,
  onSwitchUiVersion,
  currentScreen,
  onNavigateHome,
  onNavigateBack,
}) => {
  return (
    <div
      style={{
        backgroundColor: 'var(--studio-bg)',
        color: 'var(--studio-text)',
      }}
      className="min-h-screen font-['Plus_Jakarta_Sans',Inter,sans-serif] flex flex-col justify-between selection:bg-blue-600 selection:text-white antialiased"
    >
      {/* Top Bar - Hidden during Live Session */}
      {currentScreen !== 'session' && (
        <header
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
          className="sticky top-0 z-40 w-full border-b px-6 py-3 flex items-center justify-between"
        >
          <div className="flex items-center gap-2.5">
            {currentScreen !== 'welcome' && onNavigateBack && (
              <button
                type="button"
                onClick={onNavigateBack}
                style={{ color: 'var(--studio-text-secondary)' }}
                className="p-1.5 rounded-lg hover:text-[var(--studio-text)] hover:bg-[var(--studio-surface-subtle)] transition-colors"
                title="Quay lại"
              >
                <ArrowLeft size={16} />
              </button>
            )}

            <button
              type="button"
              onClick={onNavigateHome}
              className="flex items-center gap-2.5 text-left"
            >
              <div
                style={{
                  backgroundColor: 'var(--studio-surface-subtle)',
                  borderColor: 'var(--studio-border-strong)',
                  color: 'var(--studio-text)',
                }}
                className="h-7 w-7 rounded-lg border flex items-center justify-center"
              >
                <Mic size={14} />
              </div>
              <span
                style={{ color: 'var(--studio-text)' }}
                className="text-sm font-semibold tracking-tight"
              >
                Smart Interview Coach
              </span>
            </button>
          </div>

          {/* UI Version Toggle (Preserved functionality) */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface-subtle)',
              borderColor: 'var(--studio-border)',
            }}
            className="flex items-center p-0.5 rounded-lg border text-xs"
          >
            <button
              type="button"
              onClick={() => onSwitchUiVersion('v1')}
              style={{
                color: uiVersion === 'v1' ? '#fff' : 'var(--studio-text-muted)',
                backgroundColor: uiVersion === 'v1' ? 'var(--studio-border-strong)' : 'transparent',
              }}
              className="px-2.5 py-1 rounded-md font-medium transition-colors"
            >
              V1
            </button>
            <button
              type="button"
              onClick={() => onSwitchUiVersion('v2')}
              style={{
                color: uiVersion === 'v2' ? '#fff' : 'var(--studio-text-muted)',
                backgroundColor: uiVersion === 'v2' ? 'var(--studio-accent)' : 'transparent',
              }}
              className="px-2.5 py-1 rounded-md font-medium transition-colors"
            >
              V2
            </button>
          </div>
        </header>
      )}

      <div className="flex-1 flex flex-col w-full relative">
        {children}
      </div>

      {/* Subtle Privacy Footer - Hidden during Live Session */}
      {currentScreen !== 'session' && (
        <footer
          style={{
            backgroundColor: 'var(--studio-bg)',
            borderColor: 'var(--studio-border)',
            color: 'var(--studio-text-muted)',
          }}
          className="w-full border-t px-6 py-2.5 flex items-center justify-between text-xs"
        >
          <span>Xử lý khuôn mặt cục bộ trên trình duyệt · Không lưu trữ video thô</span>
        </footer>
      )}
    </div>
  );
};
