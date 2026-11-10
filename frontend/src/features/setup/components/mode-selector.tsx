import React from 'react';
import { Check, Shield, Zap } from 'lucide-react';
import { SessionMode } from '../../../types';

interface ModeSelectorProps {
  selectedMode: SessionMode;
  onModeChange: (mode: SessionMode) => void;
}

export const ModeSelector: React.FC<ModeSelectorProps> = ({ selectedMode, onModeChange }) => {
  return (
    <div className="bg-[#0B0F19] rounded-2xl p-6 border border-slate-800/60 space-y-4">
      <div>
        <span className="text-[11px] font-bold text-blue-400 uppercase tracking-wider block font-['JetBrains_Mono',monospace]">
          Bước 02
        </span>
        <h2 className="text-lg font-semibold text-white">Chế độ phản hồi</h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onModeChange('B')}
          className={`text-left p-4 rounded-xl border transition-all ${
            selectedMode === 'B'
              ? 'bg-blue-950/40 border-blue-500/80 shadow-sm ring-1 ring-blue-500/50'
              : 'bg-slate-900/40 border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Zap size={14} className="text-amber-400" />
              Thời gian thực (Mode B)
            </span>
            {selectedMode === 'B' && <Check size={14} className="text-blue-400" />}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Nhận tín hiệu nhắc nhở nhẹ nhàng khi nói quá nhanh/chậm hoặc ánh mắt mất tập trung.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onModeChange('A')}
          className={`text-left p-4 rounded-xl border transition-all ${
            selectedMode === 'A'
              ? 'bg-blue-950/40 border-blue-500/80 shadow-sm ring-1 ring-blue-500/50'
              : 'bg-slate-900/40 border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Shield size={14} className="text-blue-400" />
              Yên tĩnh (Mode A)
            </span>
            {selectedMode === 'A' && <Check size={14} className="text-blue-400" />}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Không hiển thị cảnh báo ngắt quãng trong lúc nói. Tổng hợp toàn bộ dữ liệu ở báo cáo cuối.
          </p>
        </button>
      </div>
    </div>
  );
};

