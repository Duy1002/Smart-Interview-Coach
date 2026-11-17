import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  BellOff,
  Bot,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Compass,
  Gauge,
  Mic,
  Palette,
  RefreshCw,
  Sparkles,
  Square,
  Volume2,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { Question, RealtimeAlert, SessionMode, SpeechSegment } from '../../../types';
import { ConnectionStatus } from '../../../hooks/useInterviewSession';
import { useRecentWpm } from '../../../hooks/useRecentWpm';
import { generateFollowup } from '../../../services/api';
import { CalmAlertToast } from '../../../components/CalmAlertToast';
import { AudioVisualizer } from '../../../components/AudioVisualizer';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { useStudioTheme, THEME_OPTIONS, StudioTheme } from '../../../context/ThemeContext';
import { cn } from '../../../utils/cn';

interface V2StudioRoomProps {
  questions: Question[];
  mode: SessionMode;
  scenario: string;
  audioLevel: number;
  activeAlert: RealtimeAlert | null;
  alertsEnabled: boolean;
  onAlertsEnabledChange: (enabled: boolean) => void;
  transcripts: SpeechSegment[];
  liveWpm?: import('../../../types').LiveWpm | null;
  currentPose: { yaw: number; pitch: number; roll: number };
  faceDetected: boolean;
  visionReady: boolean;
  visionError: string | null;
  deviationSeconds: number;
  neutralCalibrated: boolean;
  calibrateNeutral: () => void;
  resetNeutral: () => void;
  startVideoTracking: (videoEl: HTMLVideoElement) => void;
  stopVideoTracking: () => void;
  onFinish: () => void;
  onReturnToSetup: () => void;
  connectionStatus: ConnectionStatus;
  isConnected: boolean;
  connectionError: string | null;
  onReconnect: () => Promise<boolean>;
}

export const V2StudioRoom: React.FC<V2StudioRoomProps> = (props) => {
  const {
    questions,
    scenario,
    audioLevel,
    activeAlert,
    alertsEnabled,
    onAlertsEnabledChange,
    transcripts, liveWpm,
    faceDetected,
    deviationSeconds,
    neutralCalibrated,
    calibrateNeutral,
    startVideoTracking,
    stopVideoTracking,
    onFinish,
    isConnected,
  } = props;

  const { theme, setTheme } = useStudioTheme();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [followupQuestion, setFollowupQuestion] = useState<string | null>(null);
  const [followupSource, setFollowupSource] = useState<string | null>(null);
  const [isLoadingFollowup, setIsLoadingFollowup] = useState(false);
  const [cameraError, setCameraError] = useState(false);

  // Timer
  useEffect(() => {
    const t = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // Keyboard shortcut: Spacebar to finish current question & next
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target === document.body) {
        e.preventDefault();
        if (currentIdx < questions.length - 1) {
          setCurrentIdx((i) => i + 1);
        } else {
          onFinish();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIdx, questions.length, onFinish]);

  // Camera setup
  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play().catch(() => {});
            if (videoRef.current) startVideoTracking(videoRef.current);
          };
        }
      })
      .catch(() => {
        if (active) setCameraError(true);
      });

    return () => {
      active = false;
      stopVideoTracking();
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [startVideoTracking, stopVideoTracking]);

  const currentQ = questions[currentIdx];
  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const { wpm: latestWpm, windowSec: wpmWindowSec, emptyLabel: wpmEmptyLabel } = useRecentWpm(transcripts, liveWpm);
  const isEyeDeviated = deviationSeconds > 2.0;

  // Followup LLM with GPT-OSS-20B (ckey.vn failover)
  const handleFollowup = async () => {
    if (!currentQ) return;
    setIsLoadingFollowup(true);
    try {
      const fullAnswer = transcripts.map((t) => t.transcript).join(' ');
      const res = await generateFollowup({
        current_question: currentQ.text,
        candidate_answer: fullAnswer,
        scenario,
      });
      setFollowupQuestion(res.followup_question);
      setFollowupSource(res.model?.replace('models/', '') || 'GPT-OSS-20B');
    } catch {
      // Keep calm
    } finally {
      setIsLoadingFollowup(false);
    }
  };

  return (
    <div
      style={{
        backgroundColor: 'var(--studio-bg)',
        color: 'var(--studio-text)',
      }}
      className="min-h-screen font-['Plus_Jakarta_Sans',sans-serif] flex flex-col justify-between select-none transition-colors duration-300"
    >
      <CalmAlertToast alert={alertsEnabled ? activeAlert : null} />

      {/* 1. TOP COCKPIT BAR */}
      <header
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
        className="px-6 py-3.5 flex items-center justify-between border-b backdrop-blur-md transition-colors"
      >
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${isConnected ? 'bg-emerald-400' : 'bg-rose-400'}`} />
              <span className={`relative inline-flex rounded-full h-2 w-2 ${isConnected ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            </span>
            <span
              style={{ color: 'var(--studio-text)' }}
              className="text-xs font-bold tracking-wider font-['JetBrains_Mono',monospace]"
            >
              {isConnected ? 'LIVE COCKPIT' : 'OFFLINE'}
            </span>
          </div>

          <div style={{ backgroundColor: 'var(--studio-border)' }} className="h-3 w-[1px]" />

          <span
            style={{
              backgroundColor: 'var(--studio-surface-subtle)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text-secondary)',
            }}
            className="font-['JetBrains_Mono',monospace] text-xs px-2.5 py-1 rounded-full border flex items-center gap-1.5"
          >
            <Clock size={12} style={{ color: 'var(--studio-accent)' }} />
            <span>{formatTime(elapsed)}</span>
          </span>

          {/* Theme Quick Switcher in Room */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface-subtle)',
              borderColor: 'var(--studio-border)',
            }}
            className="hidden sm:flex items-center gap-1 ml-2 p-1 rounded-full border text-[11px] font-['JetBrains_Mono',monospace]"
          >
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                style={{
                  backgroundColor: theme === opt.id ? 'var(--studio-accent)' : 'transparent',
                  color: theme === opt.id ? '#fff' : 'var(--studio-text-secondary)',
                }}
                className="px-2.5 py-0.5 rounded-full transition-all flex items-center gap-1"
                title={opt.description}
              >
                <span>{opt.icon}</span>
                <span className="hidden md:inline">{opt.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Global Toolbar Controls */}
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onAlertsEnabledChange(!alertsEnabled)}
            icon={alertsEnabled ? <Bell size={13} className="text-amber-500" /> : <BellOff size={13} />}
            style={{ color: 'var(--studio-text-secondary)' }}
            className="text-xs hover:text-[var(--studio-text)]"
          >
            {alertsEnabled ? 'Cảnh báo Bật' : 'Cảnh báo Tắt'}
          </Button>

          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              if (window.confirm('Kết thúc phỏng vấn và xuất báo cáo năng lực?')) onFinish();
            }}
            icon={<Square size={12} fill="currentColor" />}
            className="h-8 text-xs font-semibold px-3.5 bg-rose-600 hover:bg-rose-500 text-white shadow-sm"
          >
            Kết thúc
          </Button>
        </div>
      </header>

      {/* 2. CENTER IMMERSIVE STAGE: CÂU HỎI & HERO VIDEO LỚN TRUNG TÂM */}
      <main className="max-w-4xl mx-auto w-full flex-1 flex flex-col justify-center px-6 py-4 space-y-6">
        {/* CINEMA HEADLINE PROMPT */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2">
            <span
              style={{
                backgroundColor: 'var(--studio-badge-bg)',
                color: 'var(--studio-badge-text)',
                borderColor: 'var(--studio-badge-border)',
              }}
              className="text-[11px] font-bold tracking-widest uppercase font-['JetBrains_Mono',monospace] px-3 py-1 rounded-full border"
            >
              CÂU HỎI {currentIdx + 1} / {questions.length} · {currentQ?.topic || 'Chuyên môn'}
            </span>
          </div>

          <h2
            style={{ color: 'var(--studio-text)' }}
            className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-relaxed max-w-3xl mx-auto"
          >
            {currentQ?.text || 'Đang tải câu hỏi phỏng vấn...'}
          </h2>

          {currentQ?.hint && (
            <p
              style={{ color: 'var(--studio-text-secondary)' }}
              className="text-xs max-w-xl mx-auto"
            >
              💡 {currentQ.hint}
            </p>
          )}
        </div>

        {/* HERO CAMERA 16:9 TRUNG TÂM */}
        <div
          style={{
            borderColor: 'var(--studio-border)',
            boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
          }}
          className="relative w-full aspect-video rounded-3xl overflow-hidden bg-black border-2 transition-all duration-300 group"
        >
          <video
            ref={videoRef}
            muted
            playsInline
            className="w-full h-full object-cover transform -scale-x-100"
          />

          {/* Over-video HUD: Micro Level góc trên bên trái */}
          <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/60 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/10 text-xs text-white">
            <Mic size={13} className={audioLevel > 15 ? 'text-emerald-400' : 'text-slate-400'} />
            <AudioVisualizer level={audioLevel} isRecording={isConnected} />
          </div>

          {/* Over-video HUD: Tốc độ WPM góc trên bên phải */}
          <div className="absolute top-4 right-4 flex items-center gap-1.5 text-xs font-['JetBrains_Mono',monospace] bg-black/60 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/10 text-white">
            <Gauge size={13} className="text-emerald-400" />
            <span>{latestWpm !== null ? `${latestWpm} WPM · ${wpmWindowSec}s gần đây` : `— · ${wpmEmptyLabel}`}</span>
          </div>

          {/* Over-video HUD: Ánh mắt & Trạng thái phía dưới */}
          <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <span
                className={`text-xs px-3.5 py-1.5 rounded-xl backdrop-blur-md font-['JetBrains_Mono',monospace] border transition-all ${
                  !faceDetected
                    ? 'bg-rose-950/80 text-rose-300 border-rose-800'
                    : isEyeDeviated
                    ? 'bg-amber-950/80 text-amber-300 border-amber-800'
                    : 'bg-black/60 text-white border-white/10'
                }`}
              >
                {!faceDetected
                  ? '⚠ Không phát hiện khuôn mặt'
                  : isEyeDeviated
                  ? '👁 Hướng mắt về Camera'
                  : '✓ Giao tiếp ánh mắt tốt'}
              </span>

              <button
                type="button"
                onClick={calibrateNeutral}
                className="text-xs px-3 py-1.5 rounded-xl backdrop-blur-md bg-black/60 text-slate-300 border border-white/10 hover:text-white hover:bg-black/80 transition-colors flex items-center gap-1.5"
                title="Lấy góc nhìn thẳng hiện tại làm chuẩn"
              >
                <Compass size={13} />
                <span>{neutralCalibrated ? 'Đã hiệu chuẩn' : 'Hiệu chuẩn thế ngồi'}</span>
              </button>
            </div>

            {/* AI Assistant Pill in Video */}
            <div className="pointer-events-auto flex items-center gap-2">
              <span className="text-[11px] font-['JetBrains_Mono',monospace] bg-black/60 text-slate-300 px-3 py-1.5 rounded-xl border border-white/10">
                Gipformer 1.5 STT
              </span>
            </div>
          </div>
        </div>

        {/* 3. DYNAMIC SUBTITLE STREAM (Không lồng thẻ - Stream chữ hiển thị dưới dạng phụ đề điện ảnh) */}
        <div
          style={{
            backgroundColor: 'var(--studio-surface)',
            borderColor: 'var(--studio-border)',
          }}
          className="w-full rounded-2xl border p-4 space-y-2 transition-colors"
        >
          <div className="flex items-center justify-between text-xs">
            <span
              style={{ color: 'var(--studio-text-secondary)' }}
              className="flex items-center gap-2 font-medium"
            >
              <span
                style={{ backgroundColor: 'var(--studio-accent)' }}
                className="w-2 h-2 rounded-full animate-pulse"
              />
              Bản ghi nhận diện giọng nói tức thì (Real-time Subtitle)
            </span>
            <span
              style={{ color: 'var(--studio-text-muted)' }}
              className="font-['JetBrains_Mono',monospace] text-[11px]"
            >
              {transcripts.length} đoạn phát biểu
            </span>
          </div>

          <div className="min-h-[44px] flex items-center">
            {transcripts.length > 0 ? (
              <p
                style={{ color: 'var(--studio-text)' }}
                className="text-sm font-medium leading-relaxed italic"
              >
                “{transcripts[transcripts.length - 1].transcript}”
                {transcripts[transcripts.length - 1].is_final === false && <span className="ml-2 text-xs not-italic opacity-60">Đang nhận dạng…</span>}
              </p>
            ) : (
              <p
                style={{ color: 'var(--studio-text-muted)' }}
                className="text-xs italic"
              >
                Hãy bắt đầu phát biểu trả lời, hệ thống Gipformer sẽ nhận dạng phụ đề trực tiếp tại đây...
              </p>
            )}
          </div>
        </div>

        {/* ADAPTIVE FOLLOWUP (OpenAI-GPT-OSS-20B) */}
        {followupQuestion && (
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-accent)',
            }}
            className="w-full rounded-2xl border p-4 animate-fade-in space-y-2 shadow-lg"
          >
            <div className="flex items-center justify-between">
              <span
                style={{ color: 'var(--studio-accent)' }}
                className="text-xs font-bold flex items-center gap-1.5 uppercase font-['JetBrains_Mono',monospace]"
              >
                <Bot size={14} /> CÂU HỎI ĐÀO SÂU TỪ CỐ VẤN AI ({followupSource})
              </span>
              <button
                type="button"
                onClick={() => setFollowupQuestion(null)}
                style={{ color: 'var(--studio-text-muted)' }}
                className="text-xs hover:text-[var(--studio-text)]"
              >
                Đóng
              </button>
            </div>
            <p
              style={{ color: 'var(--studio-text)' }}
              className="text-sm font-semibold leading-relaxed"
            >
              {followupQuestion}
            </p>
          </div>
        )}
      </main>

      {/* 4. BOTTOM FLOATING ACTION COCKPIT */}
      <footer
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
        className="w-full border-t px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors"
      >
        <div className="flex items-center gap-3 text-xs">
          {/* Ask AI Followup */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleFollowup}
            disabled={isLoadingFollowup || transcripts.length === 0}
            icon={isLoadingFollowup ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />}
            style={{
              borderColor: 'var(--studio-border)',
              backgroundColor: 'var(--studio-surface-subtle)',
              color: 'var(--studio-text)',
            }}
            className="h-10 text-xs"
          >
            {isLoadingFollowup ? 'AI đang suy nghĩ...' : 'Hỏi sâu thêm về câu trả lời này (GPT-OSS-20B)'}
          </Button>

          <span
            style={{ color: 'var(--studio-text-muted)' }}
            className="hidden md:inline font-['JetBrains_Mono',monospace] text-[11px]"
          >
            Nhấn <kbd className="px-1.5 py-0.5 rounded border border-current text-[10px]">Phím cách</kbd> để sang câu tiếp theo
          </span>
        </div>

        {/* Primary Next Action */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          {currentIdx < questions.length - 1 ? (
            <Button
              variant="default"
              size="lg"
              onClick={() => setCurrentIdx((i) => i + 1)}
              icon={<ChevronRight size={18} />}
              style={{ backgroundColor: 'var(--studio-accent)' }}
              className="h-11 px-6 font-bold text-white shadow-lg flex-1 sm:flex-none hover:opacity-90"
            >
              Câu tiếp theo ({currentIdx + 2}/{questions.length})
            </Button>
          ) : (
            <Button
              variant="default"
              size="lg"
              onClick={onFinish}
              icon={<Check size={18} />}
              className="h-11 px-8 font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-950/30 flex-1 sm:flex-none"
            >
              Hoàn thành phỏng vấn
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
};
