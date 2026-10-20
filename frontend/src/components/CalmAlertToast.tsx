import React from 'react';
import { RealtimeAlert } from '../types';
import { AlertCircle, Eye, Volume2 } from 'lucide-react';

interface CalmAlertToastProps {
  alert: RealtimeAlert | null;
}

export const CalmAlertToast: React.FC<CalmAlertToastProps> = ({ alert }) => {
  if (!alert) return null;

  const isVision = alert.category === 'vision';

  return (
    <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 transition-all duration-300 ease-out transform animate-bounce-subtle">
      <div className="flex items-center gap-3 px-5 py-3 rounded-full bg-slate-900/90 border border-amber-500/40 shadow-2xl shadow-amber-500/10 backdrop-blur-md text-amber-200">
        <div className="p-1.5 rounded-full bg-amber-500/20 text-amber-400">
          {isVision ? <Eye className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </div>
        <div className="text-sm font-medium tracking-wide">
          {alert.message}
        </div>
      </div>
    </div>
  );
};
