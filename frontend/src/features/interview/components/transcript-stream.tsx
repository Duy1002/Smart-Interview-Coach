import React from 'react';
import { Mic } from 'lucide-react';
import { SpeechSegment } from '../../../types';
import { Badge } from '../../../components/ui/badge';

interface TranscriptStreamProps {
  transcripts: SpeechSegment[];
  formatTime: (sec: number) => string;
  transcriptEndRef: React.RefObject<HTMLDivElement>;
  totalFillers: number;
}

export const TranscriptStream: React.FC<TranscriptStreamProps> = ({
  transcripts,
  formatTime,
  transcriptEndRef,
  totalFillers,
}) => {
  return (
    <div className="bg-[#0B0F19] rounded-2xl p-6 border border-slate-800/60 flex flex-col h-[580px]">
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800/60">
        <div className="flex items-center gap-2">
          <Mic size={15} className="text-blue-400" />
          <h3 className="text-sm font-semibold text-white">Bản nhận dạng giọng nói (Live)</h3>
        </div>
        <Badge variant="subtle" className="font-['JetBrains_Mono',monospace]">
          {transcripts.length} lượt phát biểu
        </Badge>
      </div>

      {/* Transcript stream entries */}
      <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 text-sm leading-relaxed">
        {transcripts.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 gap-2">
            <Mic size={24} className="opacity-40 animate-pulse text-blue-400" />
            <p className="text-xs">Đang lắng nghe câu trả lời qua micro của bạn...</p>
            <p className="text-[11px] text-slate-600 max-w-xs">
              Hãy bắt đầu trả lời bằng giọng nói tự nhiên, hệ thống sẽ phiên âm và tính tốc độ WPM tức thì.
            </p>
          </div>
        ) : (
          transcripts.map((seg, idx) => (
            <div
              key={`${seg.timestamp}-${idx}`}
              className="p-3.5 rounded-xl bg-slate-900/40 border border-slate-800/40 space-y-1.5 transition-all"
            >
              <div className="flex items-center justify-between text-[11px] font-['JetBrains_Mono',monospace] text-slate-400">
                <span>{formatTime(seg.timestamp)}</span>
                <span
                  className={`font-semibold ${
                    seg.wpm == null ? 'text-slate-400' : seg.wpm < 100
                      ? 'text-amber-400'
                      : seg.wpm > 170
                      ? 'text-rose-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {seg.wpm == null ? 'Chưa đo được' : `${seg.wpm} WPM`}
                </span>
              </div>

              <p className="text-slate-200">{seg.transcript}</p>
              {seg.is_final === false && <small>Đang nhận dạng…</small>}

              {seg.fillers.length > 0 && (
                <div className="text-[11px] text-amber-300/80 pt-1">
                  Từ đệm phát hiện: {seg.fillers.join(', ')}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={transcriptEndRef} />
      </div>

      {/* Footer statistics */}
      <div className="pt-3 mt-2 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-400">
        <span>Tổng từ đệm: <strong className="text-slate-200">{totalFillers}</strong></span>
        <span className="text-[11px] text-slate-500">Mô hình STT: Gipformer 1.5</span>
      </div>
    </div>
  );
};

