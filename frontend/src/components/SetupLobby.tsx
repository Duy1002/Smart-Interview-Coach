import React, { useEffect, useRef, useState } from 'react';
import { Bot, Briefcase, Camera, Mic, Play, Settings2, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
import { Question, ScenarioSummary, SessionMode } from '../types';
import { AudioVisualizer } from './AudioVisualizer';

interface SetupLobbyProps {
  questions: Question[];
  selectedMode: SessionMode;
  onModeChange: (mode: SessionMode) => void;
  scenarios?: ScenarioSummary[];
  selectedScenario?: string;
  onScenarioChange?: (scenarioId: string) => void;
  onStart: () => void;
  isMediaPipeReady: boolean;
  calibrateNeutral: () => void;
  neutralCalibrated: boolean;
  audioLevel: number;
}

export const SetupLobby: React.FC<SetupLobbyProps> = ({
  questions,
  selectedMode,
  onModeChange,
  scenarios = [],
  selectedScenario = 'ai_intern',
  onScenarioChange,
  onStart,
  isMediaPipeReady,
  calibrateNeutral,
  neutralCalibrated,
  audioLevel,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [streamReady, setStreamReady] = useState(false);

  useEffect(() => {
    let localStream: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({ video: { width: 640, height: 480 }, audio: false })
      .then((stream) => {
        localStream = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
          setStreamReady(true);
        }
      })
      .catch((err) => {
        console.error('Cannot access camera in lobby:', err);
      });

    return () => {
      if (localStream) {
        localStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold uppercase tracking-wider">
          Bài Tập Lớn - Tương tác người - máy (Nhóm 11)
        </div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-white tracking-tight">
          Smart Interview Coach
        </h1>
        <p className="text-slate-400 text-sm md:text-base max-w-2xl mx-auto">
          Hệ thống hỗ trợ luyện phỏng vấn đa phương thức (Webcam & Micro): Phân tích tốc độ nói WPM, từ đệm tiếng Việt và hướng mặt.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        {/* Left Column: Camera Preview & Calibration */}
        <div className="md:col-span-7 space-y-4">
          <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 shadow-xl aspect-video flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              className="w-full h-full object-cover transform -scale-x-100"
            />
            {!streamReady && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 text-slate-400 gap-2">
                <Camera className="w-8 h-8 animate-pulse text-indigo-400" />
                <span className="text-sm">Đang kết nối webcam...</span>
              </div>
            )}

            {/* Overlay indicators */}
            <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-950/70 backdrop-blur-md border border-slate-700/60 text-xs">
              <span className={`w-2 h-2 rounded-full ${streamReady ? 'bg-emerald-400' : 'bg-amber-400 animate-ping'}`} />
              <span>{streamReady ? 'Camera sẵn sàng' : 'Chờ camera'}</span>
            </div>

            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-3 px-4 py-2 rounded-xl bg-slate-950/80 backdrop-blur-md border border-slate-700/60">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Mic className="w-4 h-4 text-indigo-400" />
                <span>Micro:</span>
                <AudioVisualizer level={audioLevel} isRecording={true} />
              </div>

              <button
                type="button"
                onClick={calibrateNeutral}
                disabled={!streamReady}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                  neutralCalibrated
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/20'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                {neutralCalibrated ? 'Đã lấy mốc trung tính' : 'Lấy mốc tư thế (C)'}
              </button>
            </div>
          </div>

          {/* Privacy Note */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-start gap-3 text-xs text-slate-400">
            <ShieldCheck className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-slate-300">Bảo mật & Quyền riêng tư: </span>
              Dữ liệu hình ảnh và âm thanh được xử lý cục bộ thời gian thực. Hệ thống không lưu trữ video thô và không đánh giá tính cách hay năng lực tuyển dụng.
            </div>
          </div>
        </div>

        {/* Right Column: Settings & Question Selection */}
        <div className="md:col-span-5 space-y-6">
          {/* Scenario Selector */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex items-center gap-2 text-white font-semibold text-sm">
              <Briefcase className="w-4 h-4 text-indigo-400" />
              <span>1. Chọn kịch bản phỏng vấn</span>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {(scenarios.length > 0 ? scenarios : [
                {
                  id: 'ai_intern',
                  title: 'Thực tập sinh Trí tuệ Nhân tạo (AI/ML Intern)',
                  description: 'Phỏng vấn kỹ thuật Machine Learning nền tảng (Overfitting, Bias/Variance, Metric phân loại) và kinh nghiệm giải quyết vấn đề mô hình thực tế.',
                  target_role: 'AI / ML Engineer',
                  icon: 'Bot',
                  question_count: 6,
                },
                {
                  id: 'general_hr',
                  title: 'Phỏng vấn Nhân sự & Hành vi (General HR)',
                  description: 'Đánh giá kỹ năng mềm, giải quyết xung đột nhóm, quản lý áp lực deadline, khả năng thích ứng và định hướng phát triển.',
                  target_role: 'Tất cả các vị trí',
                  icon: 'Users',
                  question_count: 6,
                }
              ]).map((sc) => {
                const isSelected = selectedScenario === sc.id;
                return (
                  <div
                    key={sc.id}
                    onClick={() => onScenarioChange && onScenarioChange(sc.id)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                      isSelected
                        ? 'bg-indigo-500/10 border-indigo-500 text-white shadow-sm ring-1 ring-indigo-500/50'
                        : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className={`mt-0.5 p-2 rounded-lg border text-indigo-400 ${
                      isSelected ? 'bg-indigo-500/20 border-indigo-500/40' : 'bg-slate-900 border-slate-800'
                    }`}>
                      {sc.id === 'ai_intern' ? <Bot className="w-4 h-4" /> : <Briefcase className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <div className={`text-sm font-semibold ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                          {sc.title}
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-medium">
                          {sc.question_count} câu hỏi
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {sc.description}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mode Selector for User Study */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex items-center gap-2 text-white font-semibold text-sm">
              <Settings2 className="w-4 h-4 text-indigo-400" />
              <span>2. Chế độ phản hồi (Thử nghiệm User Study)</span>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <label
                onClick={() => onModeChange('B')}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                  selectedMode === 'B'
                    ? 'bg-indigo-500/10 border-indigo-500 text-white shadow-sm ring-1 ring-indigo-500/50'
                    : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="session_mode"
                  checked={selectedMode === 'B'}
                  onChange={() => onModeChange('B')}
                  className="mt-1 accent-indigo-500"
                />
                <div>
                  <div className="text-sm font-semibold text-slate-200">
                    Chế độ B (Cảnh báo thời gian thực)
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Nhận tín hiệu nhắc nhở tinh tế khi nói quá nhanh, quá nhiều từ đệm hoặc lệch hướng mặt kéo dài.
                  </div>
                </div>
              </label>

              <label
                onClick={() => onModeChange('A')}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all flex items-start gap-3 ${
                  selectedMode === 'A'
                    ? 'bg-indigo-500/10 border-indigo-500 text-white shadow-sm ring-1 ring-indigo-500/50'
                    : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="session_mode"
                  checked={selectedMode === 'A'}
                  onChange={() => onModeChange('A')}
                  className="mt-1 accent-indigo-500"
                />
                <div>
                  <div className="text-sm font-semibold text-slate-200">
                    Chế độ A (Chỉ xem báo cáo sau buổi)
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Không hiển thị bất kỳ cảnh báo nào trong khi nói. Toàn bộ chỉ số được tổng hợp vào Dashboard cuối buổi.
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Question Bank Preview */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-400 uppercase tracking-wider">
                3. Ngân hàng câu hỏi ({questions.length} câu)
              </span>
              <span className="text-[11px] text-indigo-400 font-medium">
                {selectedScenario === 'ai_intern' ? 'Kịch bản AI Intern' : 'Kịch bản General HR'}
              </span>
            </div>
            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {questions.map((q, idx) => (
                <div key={q.id} className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-indigo-400">Câu {idx + 1} • {q.category}</span>
                    {q.topic && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-medium shrink-0">
                        {q.topic}
                      </span>
                    )}
                  </div>
                  <div className="text-slate-200 font-medium leading-relaxed">{q.text}</div>
                  <div className="text-[11px] text-slate-400 italic pt-0.5">💡 Gợi ý: {q.hint}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Start CTA Button */}
          <button
            type="button"
            onClick={onStart}
            disabled={!streamReady}
            className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-cyan-500 hover:from-indigo-500 hover:to-cyan-400 text-white font-bold text-base shadow-lg shadow-indigo-500/25 transition-all transform hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Play className="w-5 h-5 fill-current" />
            Bắt đầu buổi luyện tập
          </button>
        </div>
      </div>
    </div>
  );
};
