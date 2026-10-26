import React, { useEffect, useRef, useState } from 'react';
import { Bot, ChevronRight, Clock, HelpCircle, Sparkles, StopCircle, UserCheck, Video } from 'lucide-react';
import { Question, RealtimeAlert, SessionMode, SpeechSegment } from '../types';
import { AudioVisualizer } from './AudioVisualizer';
import { CalmAlertToast } from './CalmAlertToast';

interface LiveSessionProps {
  questions: Question[];
  mode: SessionMode;
  scenario?: string;
  audioLevel: number;
  activeAlert: RealtimeAlert | null;
  transcripts: SpeechSegment[];
  currentPose: { yaw: number; pitch: number; roll: number };
  faceDetected: boolean;
  deviationSeconds: number;
  neutralCalibrated: boolean;
  calibrateNeutral: () => void;
  resetNeutral: () => void;
  startVideoTracking: (videoEl: HTMLVideoElement) => void;
  stopVideoTracking: () => void;
  onFinish: () => void;
}

export const LiveSession: React.FC<LiveSessionProps> = ({
  questions,
  mode,
  scenario = 'ai_intern',
  audioLevel,
  activeAlert,
  transcripts,
  currentPose,
  faceDetected,
  deviationSeconds,
  neutralCalibrated,
  calibrateNeutral,
  resetNeutral,
  startVideoTracking,
  stopVideoTracking,
  onFinish,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [followupQuestion, setFollowupQuestion] = useState<string | null>(null);
  const [isLoadingFollowup, setIsLoadingFollowup] = useState(false);
  const [followupSource, setFollowupSource] = useState<string | null>(null);
  const [followupError, setFollowupError] = useState<string | null>(null);

  // Reset followup question whenever moving to next question
  useEffect(() => {
    setFollowupQuestion(null);
    setFollowupError(null);
    setFollowupSource(null);
  }, [currentQuestionIdx]);

  // Timer
  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Video feed initialization
  useEffect(() => {
    let localStream: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({ video: { width: 640, height: 480 }, audio: false })
      .then((stream) => {
        localStream = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
          startVideoTracking(videoRef.current);
        }
      })
      .catch((err) => console.error('Error starting video in live session:', err));

    return () => {
      stopVideoTracking();
      if (localStream) {
        localStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [startVideoTracking, stopVideoTracking]);

  // Auto scroll transcript
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  const currentQ = questions[currentQuestionIdx] || questions[0];

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleRequestFollowup = async () => {
    const fullTranscript = transcripts.map((t) => t.transcript).join(' ').trim();
    if (!fullTranscript || fullTranscript.split(/\s+/).length < 3) {
      setFollowupError('Vui lòng trả lời ít nhất vài câu qua micro trước khi yêu cầu câu hỏi đào sâu từ AI.');
      return;
    }

    setIsLoadingFollowup(true);
    setFollowupError(null);
    try {
      const res = await fetch('http://localhost:8000/api/generate-followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          current_question: currentQ.text,
          candidate_answer: fullTranscript,
          scenario: scenario || 'ai_intern',
        }),
      });
      const data = await res.json();
      if (data.followup_question) {
        setFollowupQuestion(data.followup_question);
        let modelLabel = data.model ? data.model.replace('models/', '') : (data.source === 'gemini' ? 'Gemini Flash' : 'AI Assistant');
        if (data.model === 'rule_engine' || data.source === 'smart_fallback') {
          modelLabel = 'rule_engine (fallback)';
        }
        setFollowupSource(modelLabel);
      } else {
        setFollowupError('Không thể tạo câu hỏi đào sâu lúc này. Vui lòng thử lại.');
      }
    } catch (err) {
      console.error('Error generating follow-up:', err);
      setFollowupError('Lỗi kết nối tới máy chủ AI.');
    } finally {
      setIsLoadingFollowup(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Calm alert banner */}
      <CalmAlertToast alert={activeAlert} />

      {/* Top Session Bar */}
      <div className="flex items-center justify-between px-6 py-3.5 rounded-2xl bg-slate-900 border border-slate-800 shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 rounded-full bg-rose-500 animate-pulse" />
          <span className="font-bold text-white text-sm tracking-wide">PHỎNG VẤN TRỰC TIẾP</span>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-semibold">
            {mode === 'B' ? 'Chế độ B: Phản hồi thời gian thực' : 'Chế độ A: Chỉ xem báo cáo'}
          </span>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 text-slate-300 font-mono text-sm">
            <Clock className="w-4 h-4 text-indigo-400" />
            <span>{formatTime(elapsedSeconds)}</span>
          </div>

          <button
            type="button"
            onClick={onFinish}
            className="px-4 py-2 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-semibold text-xs flex items-center gap-2 shadow-md shadow-rose-600/20 transition-all"
          >
            <StopCircle className="w-4 h-4" />
            Kết thúc phỏng vấn
          </button>
        </div>
      </div>

      {/* Main Grid: Left Questions & Transcripts, Right Camera & HUD */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Question & Live Speech */}
        <div className="lg:col-span-7 space-y-5">
          {/* Question Card */}
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-indigo-400 uppercase tracking-wider">
                Câu hỏi {currentQuestionIdx + 1} / {questions.length} • {currentQ?.category}
              </span>
              <AudioVisualizer level={audioLevel} isRecording={true} />
            </div>

            <h2 className="text-xl md:text-2xl font-bold text-white leading-relaxed">
              {currentQ?.text}
            </h2>

            {currentQ?.hint && (
              <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400 flex items-start gap-2">
                <HelpCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{currentQ.hint}</span>
              </div>
            )}

            {/* AI Follow-up Feedback Section */}
            {isLoadingFollowup && (
              <div className="p-3.5 rounded-xl bg-indigo-950/40 border border-indigo-500/30 flex items-center gap-3 text-xs text-indigo-300 animate-pulse">
                <Bot className="w-4 h-4 animate-spin text-indigo-400 shrink-0" />
                <span>Trợ lý AI đang phân tích câu trả lời của bạn để đặt câu hỏi đào sâu...</span>
              </div>
            )}

            {followupError && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">
                ⚠️ {followupError}
              </div>
            )}

            {followupQuestion && (
              <div className="p-4 rounded-xl bg-gradient-to-br from-indigo-950/70 via-slate-900/90 to-purple-950/60 border border-indigo-500/40 space-y-2 shadow-lg">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-indigo-300 flex items-center gap-1.5 uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                    Câu hỏi chuyên sâu từ AI phỏng vấn (Follow-up)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      followupSource?.includes('fallback') || followupSource?.includes('rule_engine')
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                    }`}
                  >
                    {followupSource || 'Gemini Flash'}
                  </span>
                </div>
                <div className="text-slate-100 font-bold text-base leading-relaxed">
                  "{followupQuestion}"
                </div>
                <div className="text-[11px] text-slate-400 italic">
                  {followupSource?.includes('fallback')
                    ? '⚡ Kích hoạt từ bộ quy tắc chuyên gia dự phòng (do lượt gọi API tạm thời quá tải).'
                    : '💡 Bạn hãy tiếp tục nói qua micro để trả lời câu hỏi chuyên sâu này.'}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="pt-3 flex items-center justify-between border-t border-slate-800/80 gap-3 flex-wrap">
              <button
                type="button"
                onClick={handleRequestFollowup}
                disabled={isLoadingFollowup}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600/20 via-purple-600/20 to-indigo-600/20 hover:from-indigo-600/30 hover:to-purple-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                <span>{isLoadingFollowup ? 'AI đang suy nghĩ...' : 'Hỏi câu hỏi đào sâu (AI Follow-up)'}</span>
              </button>

              <div className="flex items-center gap-2 ml-auto">
                {currentQuestionIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentQuestionIdx((p) => p + 1)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-all"
                  >
                    <span>Câu hỏi kế tiếp</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onFinish}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition-all"
                  >
                    <StopCircle className="w-4 h-4" />
                    <span>Hoàn thành & Xem báo cáo</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Live Transcript Stream */}
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 shadow-lg space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold uppercase tracking-wider">Nhận diện giọng nói trực tiếp (STT)</span>
              <span>{transcripts.length} đoạn đã nói</span>
            </div>

            <div className="h-56 overflow-y-auto space-y-2.5 pr-2">
              {transcripts.length === 0 ? (
                <div className="h-full flex items-center justify-center text-slate-500 text-xs italic">
                  Đang lắng nghe qua micro... Hãy bắt đầu câu trả lời của bạn!
                </div>
              ) : (
                transcripts.map((t, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 space-y-1 text-xs">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>[{t.timestamp}s] ({t.duration_sec}s)</span>
                      <span className="font-mono text-indigo-400 font-semibold">{t.wpm} WPM</span>
                    </div>
                    <div className="text-slate-200 leading-normal">
                      {t.transcript}
                    </div>
                    {t.fillers && t.fillers.length > 0 && (
                      <div className="flex items-center gap-1 pt-1 flex-wrap">
                        <span className="text-[10px] text-amber-400/80 font-medium">Từ đệm:</span>
                        {t.fillers.map((f, fi) => (
                          <span key={fi} className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 text-[10px] border border-amber-500/20">
                            {f}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>
          </div>
        </div>

        {/* Right Column: Webcam Feed & Pose HUD */}
        <div className="lg:col-span-5 space-y-4">
          <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 shadow-xl aspect-video flex items-center justify-center">
            <video
              ref={videoRef}
              muted
              playsInline
              className="w-full h-full object-cover transform -scale-x-100"
            />

            {/* Top HUD: Angles */}
            <div className="absolute top-3 left-3 flex flex-col gap-1 px-3 py-2 rounded-xl bg-slate-950/80 backdrop-blur-md border border-slate-700/60 font-mono text-[11px]">
              <span className={Math.abs(currentPose.yaw) >= 25 ? 'text-amber-400 font-bold' : 'text-slate-300'}>
                Yaw: {currentPose.yaw >= 0 ? `+${currentPose.yaw.toFixed(1)}` : currentPose.yaw.toFixed(1)}°
              </span>
              <span className={Math.abs(currentPose.pitch) >= 20 ? 'text-amber-400 font-bold' : 'text-slate-300'}>
                Pitch: {currentPose.pitch >= 0 ? `+${currentPose.pitch.toFixed(1)}` : currentPose.pitch.toFixed(1)}°
              </span>
              <span className="text-slate-400">
                Roll: {currentPose.roll >= 0 ? `+${currentPose.roll.toFixed(1)}` : currentPose.roll.toFixed(1)}°
              </span>
            </div>

            {/* Top Right: Face status */}
            <div className="absolute top-3 right-3 px-3 py-1 rounded-full bg-slate-950/80 backdrop-blur-md border border-slate-700/60 text-[11px] flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${faceDetected ? 'bg-emerald-400' : 'bg-rose-500'}`} />
              <span className="text-slate-200">{faceDetected ? 'Nhận diện mặt' : 'Mất dấu mặt'}</span>
            </div>

            {/* Bottom HUD: Deviation Window Progress */}
            <div className="absolute bottom-3 left-3 right-3 p-2.5 rounded-xl bg-slate-950/85 backdrop-blur-md border border-slate-700/60 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400 font-medium">Thời gian lệch (Cửa sổ 6s):</span>
                <span className={`font-mono font-bold ${deviationSeconds >= 5.0 ? 'text-rose-400' : 'text-indigo-400'}`}>
                  {deviationSeconds.toFixed(1)}s / 6.0s
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    deviationSeconds >= 5.0 ? 'bg-rose-500' : deviationSeconds >= 3.0 ? 'bg-amber-400' : 'bg-indigo-500'
                  }`}
                  style={{ width: `${Math.min(100, (deviationSeconds / 6.0) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Quick Pose Adjustment Controls */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs">
            <span className="text-slate-400">Mốc chuẩn: {neutralCalibrated ? 'Đã hiệu chuẩn' : 'Chưa hiệu chuẩn'}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={calibrateNeutral}
                className="px-2.5 py-1 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-white font-medium flex items-center gap-1"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Lấy lại mốc (C)
              </button>
              {neutralCalibrated && (
                <button
                  type="button"
                  onClick={resetNeutral}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium"
                >
                  Xóa mốc (R)
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
