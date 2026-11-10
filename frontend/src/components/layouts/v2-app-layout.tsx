import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, ArrowLeft, Palette, Check } from 'lucide-react';
import { useStudioTheme, THEME_OPTIONS, StudioTheme } from '../../context/ThemeContext';
import { cn } from '../../utils/cn';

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
  const { theme, setTheme } = useStudioTheme();
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

  // Close theme menu on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setIsThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeThemeMeta = THEME_OPTIONS.find((t) => t.id === theme) || THEME_OPTIONS[0];

  return (
    <div
      style={{
        backgroundColor: 'var(--studio-bg)',
        color: 'var(--studio-text)',
      }}
      className="min-h-screen font-['Plus_Jakarta_Sans',sans-serif] flex flex-col justify-between selection:bg-blue-600 selection:text-white antialiased transition-colors duration-300"
    >
      {/* 1. TOP STATUS BAR (Cockpit Bar) */}
      <header
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
        className="sticky top-0 z-40 w-full border-b backdrop-blur-md px-6 py-3.5 flex items-center justify-between transition-colors duration-300"
      >
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-3">
          {currentScreen !== 'welcome' && onNavigateBack && currentScreen !== 'session' && (
            <button
              type="button"
              onClick={onNavigateBack}
              style={{ color: 'var(--studio-text-secondary)' }}
              className="p-1.5 rounded-lg hover:text-[var(--studio-text)] hover:bg-[var(--studio-surface-subtle)] transition-colors mr-1"
              title="Quay lại"
            >
              <ArrowLeft size={16} />
            </button>
          )}

          <div
            onClick={currentScreen !== 'session' ? onNavigateHome : undefined}
            className={cn(
              'flex items-center gap-2.5',
              currentScreen !== 'session' && 'cursor-pointer group'
            )}
          >
            <div
              style={{ backgroundColor: 'var(--studio-accent)' }}
              className="h-8 w-8 rounded-xl flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform"
            >
              <Sparkles size={16} />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight flex items-center gap-1.5 leading-none">
                <span style={{ color: 'var(--studio-text)' }}>SMART INTERVIEW COACH</span>
                <span
                  style={{
                    backgroundColor: 'var(--studio-badge-bg)',
                    color: 'var(--studio-badge-text)',
                    borderColor: 'var(--studio-badge-border)',
                  }}
                  className="text-[10px] font-['JetBrains_Mono',monospace] px-1.5 py-0.5 rounded border font-semibold"
                >
                  PRO STUDIO
                </span>
              </div>
              <span
                style={{ color: 'var(--studio-text-secondary)' }}
                className="text-[11px] font-medium"
              >
                Hệ thống phỏng vấn AI chuẩn HCI & Impeccable
              </span>
            </div>
          </div>
        </div>

        {/* Right: Theme Selector + Version Switcher */}
        <div className="flex items-center gap-3">
          {/* THEME PICKER DROPDOWN */}
          <div className="relative" ref={themeMenuRef}>
            <button
              type="button"
              onClick={() => setIsThemeMenuOpen(!isThemeMenuOpen)}
              style={{
                backgroundColor: 'var(--studio-surface-subtle)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-text)',
              }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-['JetBrains_Mono',monospace] hover:border-[var(--studio-border-strong)] transition-all shadow-sm"
              title="Chọn Theme giao diện"
            >
              <span className="text-sm leading-none">{activeThemeMeta.icon}</span>
              <span className="font-semibold hidden sm:inline">{activeThemeMeta.name}</span>
              <span
                style={{ backgroundColor: activeThemeMeta.color }}
                className="w-2 h-2 rounded-full hidden md:inline-block"
              />
            </button>

            {isThemeMenuOpen && (
              <div
                style={{
                  backgroundColor: 'var(--studio-surface)',
                  borderColor: 'var(--studio-border)',
                  boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
                }}
                className="absolute right-0 mt-2 w-64 rounded-2xl border p-2 z-50 animate-fade-in font-['Plus_Jakarta_Sans',sans-serif]"
              >
                <div className="px-3 py-1.5 text-[11px] font-bold text-[var(--studio-text-muted)] uppercase tracking-wider font-['JetBrains_Mono',monospace]">
                  Bảng Theme Không Dập Khuôn
                </div>
                <div className="space-y-1">
                  {THEME_OPTIONS.map((opt) => {
                    const isSelected = opt.id === theme;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setTheme(opt.id);
                          setIsThemeMenuOpen(false);
                        }}
                        style={{
                          backgroundColor: isSelected ? 'var(--studio-surface-subtle)' : 'transparent',
                        }}
                        className={cn(
                          'w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-2.5 transition-all text-xs group hover:bg-[var(--studio-surface-hover)]'
                        )}
                      >
                        <span className="text-lg leading-none mt-0.5">{opt.icon}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span
                              style={{ color: isSelected ? 'var(--studio-accent)' : 'var(--studio-text)' }}
                              className="font-bold text-xs"
                            >
                              {opt.name}
                            </span>
                            <span
                              style={{
                                backgroundColor: isSelected ? 'var(--studio-badge-bg)' : 'transparent',
                                color: isSelected ? 'var(--studio-badge-text)' : 'var(--studio-text-muted)',
                              }}
                              className="text-[10px] font-['JetBrains_Mono',monospace] px-1.5 py-0.5 rounded"
                            >
                              {opt.badge}
                            </span>
                          </div>
                          <p
                            style={{ color: 'var(--studio-text-secondary)' }}
                            className="text-[11px] leading-tight mt-0.5"
                          >
                            {opt.description}
                          </p>
                        </div>
                        {isSelected && (
                          <Check size={14} style={{ color: 'var(--studio-accent)' }} className="mt-1 flex-none" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Switcher Pill V1 vs V2 */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface-subtle)',
              borderColor: 'var(--studio-border)',
            }}
            className="flex items-center p-1 rounded-full border text-xs font-['JetBrains_Mono',monospace]"
          >
            <button
              type="button"
              onClick={() => onSwitchUiVersion('v1')}
              style={{
                color: uiVersion === 'v1' ? '#fff' : 'var(--studio-text-secondary)',
                backgroundColor: uiVersion === 'v1' ? 'var(--studio-border-strong)' : 'transparent',
              }}
              className="px-3 py-1 rounded-full font-medium transition-all"
            >
              V1 Classic
            </button>
            <button
              type="button"
              onClick={() => onSwitchUiVersion('v2')}
              style={{
                color: uiVersion === 'v2' ? '#fff' : 'var(--studio-text-secondary)',
                backgroundColor: uiVersion === 'v2' ? 'var(--studio-accent)' : 'transparent',
              }}
              className="px-3 py-1 rounded-full font-bold transition-all shadow-sm"
            >
              V2 Studio
            </button>
          </div>
        </div>
      </header>

      {/* 2. BODY WORKSPACE */}
      <div className="flex-1 flex flex-col w-full relative">
        {children}
      </div>

      {/* 3. SUBTLE BOTTOM DOCK */}
      <footer
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-text-muted)',
        }}
        className="w-full border-t px-6 py-3 flex items-center justify-between text-xs font-['JetBrains_Mono',monospace] transition-colors duration-300"
      >
        <div className="flex items-center gap-2">
          <span
            style={{ backgroundColor: 'var(--studio-accent)' }}
            className="h-2 w-2 rounded-full animate-pulse"
          />
          <span style={{ color: 'var(--studio-text-secondary)' }}>
            ENGINE: MEDIAPIPE FACE MESH & GIPFORMER STT · LLM: OPENAI-GPT-OSS-20B
          </span>
        </div>
        <div className="hidden sm:block">
          <span style={{ color: 'var(--studio-text-secondary)' }}>
            HCI PRINCIPLES: ZERO-NESTED CARDS · WCAG AAA · FITTS & HICK
          </span>
        </div>
      </footer>
    </div>
  );
};
