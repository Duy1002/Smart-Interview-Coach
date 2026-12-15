import React from 'react';
import { RealtimeAlert } from '../types';
import { Eye, Volume2 } from 'lucide-react';

interface CalmAlertToastProps { alert: RealtimeAlert | null; }

// Calm / Quiet Alert: Visual-only toast by default (no audio playback) to prevent candidate distraction.
export const CalmAlertToast: React.FC<CalmAlertToastProps> = ({ alert }) => {
  if (!alert) return null;
  const Icon = alert.category === 'vision' ? Eye : Volume2;
  return <div className="alert-toast" role="status" aria-live="polite"><Icon size={16} /><span>{alert.message}</span></div>;
};
