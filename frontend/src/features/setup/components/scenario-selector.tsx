import React, { useState } from 'react';
import { Bot, ChevronDown, LoaderCircle, Sparkles } from 'lucide-react';
import { Question, ScenarioSummary } from '../../../types';
import { Badge } from '../../../components/ui/badge';

interface ScenarioSelectorProps {
  scenarios: ScenarioSummary[];
  selectedScenario: string;
  onScenarioChange: (scenarioId: string) => void;
  scenarioState: 'loading' | 'ready' | 'empty' | 'error';
  questions: Question[];
  questionState: 'loading' | 'ready' | 'empty' | 'error';
}

export const ScenarioSelector: React.FC<ScenarioSelectorProps> = ({
  scenarios,
  selectedScenario,
  onScenarioChange,
  scenarioState,
  questions,
  questionState,
}) => {
  const [showQuestionPreview, setShowQuestionPreview] = useState(false);

  return (
    <div className="bg-[#0B0F19] rounded-2xl p-6 border border-slate-800/60 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-[11px] font-bold text-blue-400 uppercase tracking-wider block font-['JetBrains_Mono',monospace]">
            Bước 01
          </span>
          <h2 className="text-lg font-semibold text-white">Chọn vị trí ứng tuyển</h2>
        </div>
        <Badge variant="subtle" className="font-['JetBrains_Mono',monospace]">
          {scenarios.length} vị trí
        </Badge>
      </div>

      {scenarioState === 'loading' && (
        <div className="flex items-center gap-2 text-xs text-slate-400 py-6 justify-center">
          <LoaderCircle size={16} className="animate-spin text-blue-400" />
          <span>Đang tải danh sách kịch bản...</span>
        </div>
      )}

      {scenarioState === 'ready' && (
        <div className="grid grid-cols-1 gap-3">
          {scenarios.map((sc) => {
            const isSelected = sc.id === selectedScenario;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onScenarioChange(sc.id)}
                className={`text-left p-4 rounded-xl transition-all flex items-start gap-4 border ${
                  isSelected
                    ? 'bg-blue-950/40 border-blue-500/80 shadow-md ring-1 ring-blue-500/50'
                    : 'bg-slate-900/40 border-slate-800 hover:border-slate-700 hover:bg-slate-900/70'
                }`}
              >
                <div
                  className={`p-2.5 rounded-xl transition-colors ${
                    isSelected ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {sc.id.includes('ai') ? <Bot size={20} /> : <Sparkles size={20} />}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white truncate">{sc.title}</h3>
                    <span className="text-[11px] font-['JetBrains_Mono',monospace] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {sc.question_count} câu hỏi
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed line-clamp-2">
                    {sc.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Accordion preview question list */}
      {questionState === 'ready' && questions.length > 0 && (
        <div className="pt-2 border-t border-slate-800/60">
          <button
            type="button"
            onClick={() => setShowQuestionPreview(!showQuestionPreview)}
            className="w-full flex items-center justify-between text-xs font-medium text-slate-400 hover:text-slate-200 py-1"
          >
            <span>Xem trước các chủ đề câu hỏi ({questions.length} câu)</span>
            <ChevronDown
              size={14}
              className={`transform transition-transform ${showQuestionPreview ? 'rotate-180' : ''}`}
            />
          </button>

          {showQuestionPreview && (
            <div className="mt-3 space-y-2 text-xs text-slate-300 max-h-48 overflow-y-auto pr-1">
              {questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-2 rounded-lg bg-slate-900/40 border border-slate-800/40 flex items-start gap-2.5"
                >
                  <span className="font-['JetBrains_Mono',monospace] text-blue-400 font-semibold">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <span className="font-semibold block text-slate-200">
                      {q.topic || q.category}
                    </span>
                    <span className="text-slate-400 text-[11px]">{q.text}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

