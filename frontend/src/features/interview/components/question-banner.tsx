import React from 'react';
import { ArrowLeft, ArrowRight, Check, CircleHelp, Sparkles, Zap } from 'lucide-react';
import { Question } from '../../../types';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';

interface QuestionBannerProps {
  currentQuestion: Question | undefined;
  currentQuestionIdx: number;
  totalQuestions: number;
  onSelectQuestion: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onFinish: () => void;
  handleFollowup: () => void;
  isLoadingFollowup: boolean;
  isConnected: boolean;
  followupQuestion: string | null;
  followupSource: string | null;
}

export const QuestionBanner: React.FC<QuestionBannerProps> = ({
  currentQuestion,
  currentQuestionIdx,
  totalQuestions,
  onSelectQuestion,
  onPrev,
  onNext,
  onFinish,
  handleFollowup,
  isLoadingFollowup,
  isConnected,
  followupQuestion,
  followupSource,
}) => {
  return (
    <div className="bg-[#0B0F19] rounded-2xl p-6 border border-slate-800/60 space-y-4">
      {/* Category header & Jump dots */}
      <div className="flex items-center justify-between">
        <Badge variant="secondary" className="bg-blue-950/60 text-blue-300 font-['JetBrains_Mono',monospace]">
          CÂU HỎI {currentQuestionIdx + 1} / {totalQuestions} · {currentQuestion?.topic || 'Phỏng vấn'}
        </Badge>

        <div className="flex items-center gap-1.5">
          {Array.from({ length: totalQuestions }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectQuestion(idx)}
              className={`h-2 rounded-full transition-all ${
                idx === currentQuestionIdx ? 'w-6 bg-blue-500' : 'w-2 bg-slate-700 hover:bg-slate-600'
              }`}
              title={`Câu hỏi số ${idx + 1}`}
            />
          ))}
        </div>
      </div>

      {/* Main question prompt */}
      <h2 className="text-xl sm:text-2xl font-semibold text-white leading-relaxed">
        {currentQuestion?.text || 'Đang tải câu hỏi phỏng vấn…'}
      </h2>

      {/* Hint if present */}
      {currentQuestion?.hint && (
        <div className="flex items-start gap-2.5 text-xs text-slate-300 bg-slate-900/60 p-3.5 rounded-xl border border-slate-800/50">
          <CircleHelp size={15} className="text-blue-400 flex-shrink-0 mt-0.5" />
          <span className="leading-relaxed">{currentQuestion.hint}</span>
        </div>
      )}

      {/* Action controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/60">
        <Button
          variant="outline"
          size="sm"
          onClick={handleFollowup}
          isLoading={isLoadingFollowup}
          disabled={!isConnected}
          icon={<Sparkles size={14} className="text-blue-400" />}
          className="border-blue-900/50 bg-blue-950/30 hover:bg-blue-900/40 text-blue-200"
        >
          Hỏi sâu hơn (GPT-OSS-20B)
        </Button>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onPrev}
            disabled={currentQuestionIdx === 0}
            icon={<ArrowLeft size={13} />}
          >
            Trước
          </Button>

          {currentQuestionIdx < totalQuestions - 1 ? (
            <Button variant="default" size="sm" onClick={onNext}>
              <span>Tiếp theo</span>
              <ArrowRight size={13} className="ml-1.5" />
            </Button>
          ) : (
            <Button variant="success" size="sm" onClick={onFinish}>
              <span>Hoàn tất</span>
              <Check size={13} className="ml-1.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Follow-up question banner */}
      {followupQuestion && (
        <div className="mt-3 p-4 rounded-xl bg-gradient-to-r from-blue-950/40 to-slate-900/40 border border-blue-800/40 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-300">
            <Zap size={13} className="text-amber-400" />
            <span>CÂU HỎI TIẾP NỐI ({followupSource})</span>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed">{followupQuestion}</p>
        </div>
      )}
    </div>
  );
};

