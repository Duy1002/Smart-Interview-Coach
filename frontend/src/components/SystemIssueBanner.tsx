import React, { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Info, RefreshCw, WifiOff, X } from 'lucide-react';
import { IssueActionKey, SystemIssue } from '../types';
import { cn } from '../utils/cn';

interface SystemIssueBannerProps {
  issues: SystemIssue[];
  onAction: (actionKey: IssueActionKey) => void;
  onDismiss?: () => void;
  className?: string;
}

export const SystemIssueBanner: React.FC<SystemIssueBannerProps> = ({
  issues,
  onAction,
  onDismiss,
  className,
}) => {
  const [expanded, setExpanded] = useState(false);

  const normalizedIssues = useMemo(() => {
    if (!issues.length) return [];
    const hasNetworkIssue = issues.some(
      (i) => i.code === 'WS_DISCONNECTED' || i.code === 'WS_RECONNECTING'
    );
    // Avoid cascading confusion: do not show STT_FAILED/STT_DELAYED while network is disconnected
    const filtered = hasNetworkIssue
      ? issues.filter((i) => i.code !== 'STT_FAILED' && i.code !== 'STT_DELAYED')
      : issues;

    return [...filtered].sort((a, b) => a.priority - b.priority);
  }, [issues]);

  if (normalizedIssues.length === 0) return null;

  const primary = normalizedIssues[0];
  const secondary = normalizedIssues.slice(1);

  const isCritical = primary.severity === 'critical';
  const isWarning = primary.severity === 'warning';

  const borderClass = isCritical
    ? 'border-rose-500/50 bg-rose-950/20'
    : isWarning
    ? 'border-amber-500/50 bg-amber-950/20'
    : 'border-sky-500/40 bg-sky-950/20';

  const iconColor = isCritical
    ? 'text-rose-400'
    : isWarning
    ? 'text-amber-400'
    : 'text-sky-400';

  const IconComponent =
    primary.code === 'WS_DISCONNECTED'
      ? WifiOff
      : primary.code === 'WS_RECONNECTING'
      ? RefreshCw
      : primary.severity === 'info'
      ? Info
      : AlertTriangle;

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        backgroundColor: 'var(--studio-surface)',
      }}
      className={cn(
        'w-full rounded-xl border px-3 py-2 transition-all shadow-sm',
        borderClass,
        className
      )}
    >
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
        {/* Left: What -> System Action */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <IconComponent
            size={16}
            className={cn(
              'flex-none',
              iconColor,
              primary.code === 'WS_RECONNECTING' && 'animate-spin'
            )}
          />
          <div className="min-w-0">
            <p
              style={{ color: 'var(--studio-text)' }}
              className="text-xs font-semibold leading-snug"
            >
              {primary.what}
            </p>
            <p
              style={{ color: 'var(--studio-text-secondary)' }}
              className="text-[11px] leading-snug"
            >
              {primary.systemAction}
            </p>
          </div>
        </div>

        {/* Right: User Actions + Secondary Issues Coalescing Badge */}
        <div className="flex items-center gap-1.5 flex-none">
          {primary.userActions?.map((act) => (
            <button
              key={act.actionKey}
              type="button"
              onClick={() => onAction(act.actionKey)}
              style={{
                borderColor: 'var(--studio-border-strong)',
                backgroundColor: 'var(--studio-surface-subtle)',
                color: 'var(--studio-text)',
              }}
              className="px-2.5 py-1 rounded-lg border text-[11px] font-medium whitespace-nowrap hover:opacity-90 transition-all"
            >
              {act.label}
            </button>
          ))}

          {secondary.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              style={{
                backgroundColor: 'var(--studio-badge-bg)',
                color: 'var(--studio-badge-text)',
                borderColor: 'var(--studio-badge-border)',
              }}
              className="px-2 py-1 rounded-lg border text-[11px] font-['JetBrains_Mono',monospace] font-semibold whitespace-nowrap flex items-center gap-1"
            >
              <span>+{secondary.length} lưu ý khác</span>
              {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
          )}

          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Đóng tạm thông báo"
              title="Đóng tạm thông báo"
              style={{ color: 'var(--studio-text-muted)' }}
              className="p-1 rounded-md hover:text-[var(--studio-text)] hover:bg-white/5 transition-colors"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Secondary Issues */}
      {expanded && secondary.length > 0 && (
        <div
          style={{ borderColor: 'var(--studio-border)' }}
          className="mt-2 pt-2 border-t space-y-1"
        >
          {secondary.map((sec) => (
            <div key={sec.code} className="flex items-start gap-2 text-xs">
              <span className="text-amber-400 font-bold">•</span>
              <div>
                <span style={{ color: 'var(--studio-text)' }} className="font-semibold">
                  {sec.what}
                </span>{' '}
                <span style={{ color: 'var(--studio-text-secondary)' }}>
                  — {sec.systemAction}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
