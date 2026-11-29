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
import { IssueActionKey, Question, RealtimeAlert, SessionMode, SpeechSegment, SystemIssue } from '../../../types';
import { ConnectionStatus } from '../../../hooks/useInterviewSession';
import { useRecentWpm } from '../../../hooks/useRecentWpm';
import { generateFollowup } from '../../../services/api';
import { CalmAlertToast } from '../../../components/CalmAlertToast';
import { SystemIssueBanner } from '../../../components/SystemIssueBanner';
import { AudioVisualizer } from '../../../components/AudioVisualizer';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { useStudioTheme } from '../../../context/ThemeContext';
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
  landmarksReliable?: boolean;
  trackingStatus?: string;
  trackingStatusMessage?: string | null;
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
  reconnectAttempt?: number;
  sttErrorCount?: number;
  lastSttError?: string | null;
  onViewPartial?: () => void;
  onReconnect: () => Promise<boolean>;
  activeSittingPosition?: 'center' | 'angled' | 'low_camera' | 'custom';
  applySittingPosition?: (pos: 'center' | 'angled' | 'low_camera') => void;
  activePreset?: 'standard' | 'strict' | 'relaxed' | 'custom';
  setThresholdPreset?: (preset: 'standard' | 'strict' | 'relaxed') => void;
  thresholds?: { yawThreshold: number; pitchThreshold: number; windowSeconds: number; deviationTriggerSeconds: number };
  isWindowDeviated?: boolean;
}

export const V2StudioRoom: React.FC<V2StudioRoomProps> = (props) => {
  const {
    questions,
    scenario,
    audioLevel,
    activeAlert,
    alertsEnabled,
    onAlertsEnabledChange,
    transcripts,
    liveWpm,
    faceDetected,
    landmarksReliable = faceDetected,
    trackingStatus,
    trackingStatusMessage,
    deviationSeconds,
    neutralCalibrated,
    calibrateNeutral,
    resetNeutral,
    startVideoTracking,
    stopVideoTracking,
    onFinish,
    onReturnToSetup,
    connectionStatus,
    isConnected,
    reconnectAttempt = 0,
    sttErrorCount = 0,
    lastSttError = null,
    onViewPartial,
    onReconnect,
    activeSittingPosition = 'center',
    applySittingPosition,
    activePreset = 'standard',
    setThresholdPreset,
    thresholds,
    isWindowDeviated,
  } = props;

  const { theme } = useStudioTheme();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [showSubtitle, setShowSubtitle] = useState(false);
  const [followupQuestion, setFollowupQuestion] = useState<string | null>(null);
  const [followupSource, setFollowupSource] = useState<string | null>(null);

  // Clear active follow-up when advancing to a new interview question
  useEffect(() => {
    setFollowupQuestion(null);
    setFollowupSource(null);
  }, [currentIdx]);
  const [isLoadingFollowup, setIsLoadingFollowup] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [showCalibrationPanel, setShowCalibrationPanel] = useState(false);
  const [micSilentSeconds, setMicSilentSeconds] = useState(0);
  const [micPermissionError, setMicPermissionError] = useState(false);

  // Timer
  useEffect(() => {
    const t = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // N17: Monitor microphone silence or hardware mute (audioLevel <= 1 continuously)
  useEffect(() => {
    if (!isConnected) {
      setMicSilentSeconds(0);
      return;
    }
    if (audioLevel > 2) {
      setMicSilentSeconds(0);
      setMicPermissionError(false);
      return;
    }
    const t = setInterval(() => {
      setMicSilentSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [audioLevel, isConnected]);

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
            videoRef.current?.play().catch(() => { });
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
  const triggerSec = thresholds?.deviationTriggerSeconds || 5.0;
  const isEyeDeviated = isWindowDeviated || deviationSeconds >= triggerSec;

  // Track recent filler words from newest transcript segment (Mode B only, single 2.5s pulse per event)
  const latestSegment = transcripts[transcripts.length - 1];
  const [recentFillerInfo, setRecentFillerInfo] = useState<{ word: string; count: number } | null>(null);
  const lastShownFillerKeyRef = useRef<string | null>(null);
  const fillerTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!alertsEnabled) {
      if (fillerTimerRef.current) {
        window.clearTimeout(fillerTimerRef.current);
        fillerTimerRef.current = null;
      }
      setRecentFillerInfo(null);
      return;
    }

    if (!latestSegment?.fillers || latestSegment.fillers.length === 0) return;

    const fillerKey = `${latestSegment.timestamp}:${latestSegment.fillers.join(',')}`;
    if (lastShownFillerKeyRef.current === fillerKey) return;
    lastShownFillerKeyRef.current = fillerKey;

    setRecentFillerInfo({
      word: latestSegment.fillers.join(', '),
      count: latestSegment.fillers.length,
    });

    if (fillerTimerRef.current) {
      window.clearTimeout(fillerTimerRef.current);
    }
    fillerTimerRef.current = window.setTimeout(() => {
      setRecentFillerInfo(null);
      fillerTimerRef.current = null;
    }, 2500);
  }, [alertsEnabled, latestSegment?.timestamp, latestSegment?.fillers?.length]);

  useEffect(() => {
    return () => {
      if (fillerTimerRef.current) {
        window.clearTimeout(fillerTimerRef.current);
      }
    };
  }, []);

  // Ambient Peripheral Cues (Calm Technology: strictly rate-limited via activeAlert in Mode B; completely off in Mode A)
  const isSpeakingFast = alertsEnabled && ((latestWpm !== null && latestWpm > 175) || activeAlert?.code === 'WPM_TOO_FAST');
  const isSpeakingSlow = alertsEnabled && ((latestWpm !== null && latestWpm < 90 && audioLevel > 15) || activeAlert?.code === 'WPM_TOO_SLOW');

  let ambientBorderColor = 'var(--studio-border)';
  let ambientBoxShadow = '0 16px 40px rgba(0,0,0,0.3)';
  let ambientInnerGlow = 'none';

  // Only illuminate border when AlertEngine emits a rate-limited activeAlert in Mode B ("no news is good news")
  if (alertsEnabled && activeAlert) {
    if (activeAlert.category === 'vision') {
      // Soft Rose Glow for sustained head pose deviation
      ambientBorderColor = '#f43f5e';
      ambientBoxShadow = '0 0 28px rgba(244, 63, 94, 0.35)';
      ambientInnerGlow = 'inset 0 0 36px rgba(244, 63, 94, 0.18)';
    } else {
      // Soft Amber Glow for speech alerts (WPM fast/slow or filler burst)
      ambientBorderColor = '#f59e0b';
      ambientBoxShadow = '0 0 28px rgba(245, 158, 11, 0.35)';
      ambientInnerGlow = 'inset 0 0 36px rgba(245, 158, 11, 0.18)';
    }
  }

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
      setFollowupSource(res.model?.replace('models/', '') || res.source || 'AI');
    } catch {
      // Keep calm
    } finally {
      setIsLoadingFollowup(false);
    }
  };

  // N17: Build prioritized active system issues
  const activeIssues: SystemIssue[] = [];
  if (connectionStatus === 'reconnecting') {
    activeIssues.push({
      code: 'WS_RECONNECTING',
      priority: 1,
      severity: 'warning',
      what: 'Kết nối tới máy chủ đang gián đoạn',
      systemAction: `Đang thử kết nối lại (lần ${Math.max(1, reconnectAttempt)}/3)... Dữ liệu đã ghi trước đó vẫn được giữ nguyên.`,
      userActions: [{ label: 'Thử lại ngay', actionKey: 'reconnect' }],
      timestampMs: Date.now(),
    });
  } else if (!isConnected) {
    activeIssues.push({
      code: 'WS_DISCONNECTED',
      priority: 1,
      severity: 'critical',
      what: 'Mất kết nối tới máy chủ xử lý',
      systemAction: 'Phiên đang ghi dở không thể tiếp tục ghi nhận thêm dữ liệu mới.',
      userActions: [
        { label: 'Thử kết nối lại', actionKey: 'reconnect' },
        ...(transcripts.length > 0 && onViewPartial ? [{ label: 'Xem kết quả đã có', actionKey: 'view_partial' as IssueActionKey }] : []),
        { label: 'Về thiết lập', actionKey: 'return_setup' },
      ],
      timestampMs: Date.now(),
    });
  }

  if (micPermissionError || micSilentSeconds >= 12) {
    activeIssues.push({
      code: 'MIC_UNAVAILABLE',
      priority: 2,
      severity: 'warning',
      what: 'Không nhận được âm thanh từ micro',
      systemAction: 'Chỉ số tốc độ nói và phụ đề đang tạm ngừng cập nhật cho đến khi có tín hiệu âm thanh.',
      userActions: [
        { label: 'Kiểm tra quyền micro', actionKey: 'check_mic' },
        { label: 'Kết thúc phiên', actionKey: 'finish' },
      ],
      timestampMs: Date.now(),
    });
  }

  if (sttErrorCount > 0 && lastSttError) {
    activeIssues.push({
      code: 'STT_FAILED',
      priority: 3,
      severity: 'info',
      what: `Có ${sttErrorCount} đoạn âm thanh chưa nhận dạng được`,
      systemAction: 'Đoạn bị ảnh hưởng chưa được tính vào báo cáo đầy đủ; hệ thống vẫn tiếp tục nghe các câu tiếp theo.',
      timestampMs: Date.now(),
    });
  }

  if (cameraError || !landmarksReliable) {
    activeIssues.push({
      code: 'VISION_UNRELIABLE',
      priority: 4,
      severity: 'info',
      what: cameraError ? 'Không mở được camera' : 'Tạm thời không đo được hướng đầu',
      systemAction: 'Phần ghi âm và phân tích giọng nói vẫn hoạt động bình thường. Hãy kiểm tra ánh sáng hoặc đưa khuôn mặt vào giữa khung hình.',
      timestampMs: Date.now(),
    });
  }

  const hasBlockingIssue = activeIssues.some((i) => i.priority <= 2);

  const handleIssueAction = async (actionKey: IssueActionKey) => {
    if (actionKey === 'reconnect') {
      await onReconnect();
    } else if (actionKey === 'check_mic') {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        s.getTracks().forEach((t) => t.stop());
        setMicPermissionError(false);
        setMicSilentSeconds(0);
      } catch {
        setMicPermissionError(true);
      }
    } else if (actionKey === 'finish') {
      onFinish();
    } else if (actionKey === 'view_partial') {
      onViewPartial?.();
    } else if (actionKey === 'return_setup') {
      onReturnToSetup();
    }
  };

  return (
    <div
      style={{
        backgroundColor: 'var(--studio-bg)',
        color: 'var(--studio-text)',
      }}
      className="min-h-screen lg:h-screen lg:overflow-hidden font-['Plus_Jakarta_Sans',sans-serif] flex flex-col justify-between select-none transition-colors duration-300"
    >
      <CalmAlertToast alert={alertsEnabled && !hasBlockingIssue ? activeAlert : null} />

      {/* 1. TOP COCKPIT BAR */}
      <header
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
        className="px-5 py-2 flex items-center justify-between border-b backdrop-blur-md transition-colors shrink-0"
      >
        <div className="flex items-center gap-3.5">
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
            className="font-['JetBrains_Mono',monospace] text-xs px-2.5 py-0.5 rounded-full border flex items-center gap-1.5"
          >
            <Clock size={12} style={{ color: 'var(--studio-accent)' }} />
            <span>{formatTime(elapsed)}</span>
          </span>
        </div>

        {/* Global Toolbar Controls */}
        <div className="flex items-center gap-2.5">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onAlertsEnabledChange(!alertsEnabled)}
            icon={alertsEnabled ? <Bell size={13} className="text-amber-500" /> : <BellOff size={13} />}
            style={{ color: 'var(--studio-text-secondary)' }}
            className="text-xs hover:text-[var(--studio-text)]"
          >
            {alertsEnabled ? 'Cảnh báo Bật' : 'Chế độ Yên tĩnh'}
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

      {/* N17: Floating System Issue Overlay (Does NOT shrink or shift camera layout) */}
      {activeIssues.length > 0 && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-3xl z-40 shadow-2xl">
          <SystemIssueBanner issues={activeIssues} onAction={handleIssueAction} />
        </div>
      )}

      {/* 2. CENTER IMMERSIVE STAGE: CÂU HỎI & HERO VIDEO LỚN TRUNG TÂM */}
      <main className="max-w-5xl mx-auto w-full flex-1 min-h-0 flex flex-col justify-center items-center px-5 py-2.5 gap-3 overflow-y-auto">
        {/* CINEMA HEADLINE PROMPT (Swaps in-place when AI Follow-up is active) */}
        <div className="text-center space-y-1.5 shrink-0 w-full max-w-3xl min-h-[84px] flex flex-col justify-center">
          <div className="inline-flex items-center justify-center gap-2 flex-wrap">
            {followupQuestion ? (
              <>
                <span
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: '#FFFFFF',
                  }}
                  className="text-[11px] font-bold tracking-widest uppercase font-['JetBrains_Mono',monospace] px-3 py-0.5 rounded-full inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Bot size={12} />
                  <span>
                    CÂU HỎI ĐÀO SÂU · TỪ CÂU {currentIdx + 1}/{questions.length}
                    {followupSource ? ` (${followupSource})` : ''}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFollowupQuestion(null);
                    setFollowupSource(null);
                  }}
                  style={{
                    backgroundColor: 'var(--studio-surface-subtle)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-text-secondary)',
                  }}
                  className="text-[11px] font-medium px-2.5 py-0.5 rounded-full border hover:text-[var(--studio-text)] transition-colors"
                >
                  ← Về câu gốc
                </button>
              </>
            ) : (
              <span
                style={{
                  backgroundColor: 'var(--studio-badge-bg)',
                  color: 'var(--studio-badge-text)',
                  borderColor: 'var(--studio-badge-border)',
                }}
                className="text-[11px] font-bold tracking-widest uppercase font-['JetBrains_Mono',monospace] px-2.5 py-0.5 rounded-full border"
              >
                CÂU HỎI {currentIdx + 1} / {questions.length} · {currentQ?.topic || 'Chuyên môn'}
              </span>
            )}
          </div>

          <h2
            style={{ color: 'var(--studio-text)' }}
            className="text-lg sm:text-xl lg:text-2xl font-extrabold tracking-tight leading-snug"
          >
            {followupQuestion || currentQ?.text || 'Đang tải câu hỏi phỏng vấn...'}
          </h2>

          {!followupQuestion && currentQ?.hint && (
            <p
              style={{ color: 'var(--studio-text-secondary)' }}
              className="text-xs max-w-2xl mx-auto line-clamp-1"
              title={currentQ.hint}
            >
              💡 {currentQ.hint}
            </p>
          )}
        </div>

        {/* HERO CAMERA 16:9 CỐ ĐỊNH KÍCH THƯỚC ỔN ĐỊNH (ZERO LAYOUT SHIFT) */}
        <div className="w-full flex items-center justify-center shrink-0">
          <div
            style={{
              borderColor: ambientBorderColor,
              boxShadow: ambientBoxShadow,
            }}
            className="relative w-full max-w-[720px] aspect-video max-h-[52vh] rounded-2xl overflow-hidden bg-black border-[3px] transition-all duration-500 group"
          >
            {/* Lớp phủ ánh sáng viền nội vi (Chỉ bật ở Mode B khi có activeAlert) */}
            <div
              style={{
                boxShadow: ambientInnerGlow,
              }}
              className="pointer-events-none absolute inset-0 rounded-2xl transition-all duration-500 z-10"
            />

            <video
              ref={videoRef}
              muted
              playsInline
              className="w-full h-full object-cover transform -scale-x-100"
            />

            {/* Over-video HUD: Micro Level góc trên bên trái */}
            <div className="absolute top-3 left-3 z-20 flex items-center gap-2 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full border border-white/10 text-xs text-white">
              <Mic size={13} className={audioLevel > 15 ? 'text-emerald-400' : 'text-slate-400'} />
              <AudioVisualizer level={audioLevel} isRecording={isConnected} />
            </div>

            {/* Over-video HUD: Tốc độ WPM góc trên bên phải (Chỉ hiển thị ở Mode B - Cảnh báo) */}
            {alertsEnabled && (
              <div
                className={`absolute top-3 right-3 z-20 flex items-center gap-1.5 text-xs font-['JetBrains_Mono',monospace] backdrop-blur-md px-3 py-1 rounded-full border transition-all ${
                  isSpeakingFast
                    ? 'bg-amber-950/85 border-amber-500 text-amber-300'
                    : isSpeakingSlow
                      ? 'bg-sky-950/85 border-sky-500 text-sky-300'
                      : 'bg-black/60 border-white/10 text-white'
                }`}
              >
                <Gauge
                  size={13}
                  className={
                    isSpeakingFast
                      ? 'text-amber-400'
                      : isSpeakingSlow
                        ? 'text-sky-400'
                        : 'text-emerald-400'
                  }
                />
                <span>{latestWpm !== null ? `${latestWpm} WPM · ${wpmWindowSec}s` : `— · ${wpmEmptyLabel}`}</span>
                {isSpeakingFast && <span className="text-[10px] font-bold text-amber-400 ml-1">(Hơi nhanh)</span>}
                {isSpeakingSlow && <span className="text-[10px] font-bold text-sky-300 ml-1">(Hơi chậm)</span>}
              </div>
            )}

            {/* Over-video HUD: Filler Word Tag (Chỉ hiển thị ở Mode B, tự ẩn sau 2.5s) */}
            {alertsEnabled && recentFillerInfo && (
              <div className="absolute top-12 right-3 z-20 animate-fade-in flex items-center gap-1.5 text-xs font-['JetBrains_Mono',monospace] bg-amber-950/90 border border-amber-500 text-amber-300 backdrop-blur-md px-3 py-1 rounded-full shadow-lg">
                <span>⚡ Từ đệm: "{recentFillerInfo.word}"</span>
              </div>
            )}

            {/* Over-video HUD: Trạng thái phía dưới */}
            <div className="absolute bottom-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
              <div className="flex items-center gap-2 pointer-events-auto">
                {/* Chỉ báo hướng mặt theo thời gian thực chỉ hiện ở Mode B */}
                {alertsEnabled && (
                  <span
                    className={`text-xs px-3 py-1 rounded-xl backdrop-blur-md font-['JetBrains_Mono',monospace] border transition-all ${!landmarksReliable
                      ? 'bg-amber-950/80 text-amber-300 border-amber-800'
                      : isEyeDeviated
                        ? 'bg-rose-950/80 text-rose-300 border-rose-800'
                        : 'bg-black/60 text-white border-white/10'
                      }`}
                  >
                    {!landmarksReliable
                      ? `⚠ Tạm thời không đo được${trackingStatusMessage ? `: ${trackingStatusMessage.replace(/^Tạm thời không đo được:?\s*/i, '')}` : ''}`
                      : isEyeDeviated
                        ? `⚠ Lệch hướng đầu (${deviationSeconds.toFixed(1)}s/${triggerSec.toFixed(0)}s)`
                        : '✓ Hướng mặt chính diện'}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setShowCalibrationPanel((prev) => !prev)}
                  disabled={!landmarksReliable}
                  className="text-xs px-2.5 py-1 rounded-xl backdrop-blur-md bg-black/60 text-slate-300 border border-white/10 hover:text-white hover:bg-black/80 transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  title={landmarksReliable ? 'Mở cài đặt hiệu chuẩn & ngưỡng tham khảo' : 'Tạm thời không thể hiệu chuẩn khi mất dấu mặt'}
                >
                  <Compass size={13} />
                  <span>{neutralCalibrated ? 'Tư thế đã ghim' : 'Hiệu chuẩn'}</span>
                </button>
              </div>

              {/* Minimal Listening Pill */}
              <div className="pointer-events-auto flex items-center gap-2">
                <span className="text-[11px] font-['JetBrains_Mono',monospace] bg-black/60 text-emerald-400 px-2.5 py-1 rounded-xl border border-white/10 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Đang lắng nghe
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* PANEL KIỂM TRA MỐC TƯ THẾ (3 VỊ TRÍ) & NGƯỠNG THAM KHẢO */}
        {showCalibrationPanel && (
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="w-full rounded-2xl border p-4 space-y-3 transition-all"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold font-['JetBrains_Mono',monospace] uppercase text-slate-300">
                Thử nghiệm mốc tư thế (3 vị trí ngồi) & Ngưỡng tham khảo
              </span>
              <button
                type="button"
                onClick={() => setShowCalibrationPanel(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Đóng ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <span className="text-[11px] text-slate-400">Chọn vị trí ngồi thử nghiệm:</span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => applySittingPosition?.('center')}
                    className={`py-1 px-2 rounded-lg border text-center transition-all ${activeSittingPosition === 'center'
                      ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600'
                      : 'bg-black/40 text-slate-300 border-white/10 hover:bg-black/60'
                      }`}
                    title="Ngồi thẳng trực diện webcam (0°, 0°)"
                  >
                    1. Chính diện
                  </button>
                  <button
                    type="button"
                    onClick={() => applySittingPosition?.('angled')}
                    className={`py-1 px-2 rounded-lg border text-center transition-all ${activeSittingPosition === 'angled'
                      ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600'
                      : 'bg-black/40 text-slate-300 border-white/10 hover:bg-black/60'
                      }`}
                    title="Camera/laptop lệch góc bên bàn (~18°)"
                  >
                    2. Lệch góc
                  </button>
                  <button
                    type="button"
                    onClick={() => applySittingPosition?.('low_camera')}
                    className={`py-1 px-2 rounded-lg border text-center transition-all ${activeSittingPosition === 'low_camera'
                      ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600'
                      : 'bg-black/40 text-slate-300 border-white/10 hover:bg-black/60'
                      }`}
                    title="Laptop để thấp nhìn hất lên hoặc tựa lưng ngửa nhẹ (~-12°)"
                  >
                    3. Cam thấp
                  </button>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={calibrateNeutral}
                    disabled={!landmarksReliable}
                    className="text-[11px] py-1 px-2.5 rounded-lg bg-indigo-950/80 text-indigo-200 border border-indigo-700 hover:bg-indigo-900 transition-all disabled:opacity-50"
                  >
                    Đo góc ngồi hiện tại
                  </button>
                  {neutralCalibrated && (
                    <button
                      type="button"
                      onClick={resetNeutral}
                      className="text-[11px] py-1 px-2 rounded-lg bg-black/40 text-slate-400 border border-white/10 hover:text-white"
                    >
                      Đặt lại tâm
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] text-slate-400">
                  Ngưỡng tham khảo (Yaw {thresholds?.yawThreshold || 25}° / Pitch {thresholds?.pitchThreshold || 20}°):
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setThresholdPreset?.('standard')}
                    className={`py-1 px-2 rounded-lg border text-center transition-all ${activePreset === 'standard'
                      ? 'bg-blue-950/80 text-blue-300 border-blue-600'
                      : 'bg-black/40 text-slate-300 border-white/10 hover:bg-black/60'
                      }`}
                    title="Tiêu chuẩn: Yaw 25°, Pitch 20°, Window 6s/5s"
                  >
                    Chuẩn (25°)
                  </button>
                  <button
                    type="button"
                    onClick={() => setThresholdPreset?.('strict')}
                    className={`py-1 px-2 rounded-lg border text-center transition-all ${activePreset === 'strict'
                      ? 'bg-blue-950/80 text-blue-300 border-blue-600'
                      : 'bg-black/40 text-slate-300 border-white/10 hover:bg-black/60'
                      }`}
                    title="Khắt khe: Yaw 18°, Pitch 15°, Window 6s, Kích hoạt ≥5s"
                  >
                    Khắt khe (18°)
                  </button>
                  <button
                    type="button"
                    onClick={() => setThresholdPreset?.('relaxed')}
                    className={`py-1 px-2 rounded-lg border text-center transition-all ${activePreset === 'relaxed'
                      ? 'bg-blue-950/80 text-blue-300 border-blue-600'
                      : 'bg-black/40 text-slate-300 border-white/10 hover:bg-black/60'
                      }`}
                    title="Linh hoạt: Yaw 30°, Pitch 25°, Window 6s, Kích hoạt ≥5s"
                  >
                    Linh hoạt (30°)
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 pt-1 leading-relaxed">
                  💡 Hệ thống ước lượng hướng đầu (Head Pose) tham khảo, không coi là eye gaze tracking chính xác.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 3. DYNAMIC SUBTITLE STREAM (Không lồng thẻ - Stream chữ hiển thị dưới dạng phụ đề điện ảnh) */}
        {!showSubtitle ? (
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="w-full rounded-2xl border px-4 py-2.5 flex items-center justify-between text-xs transition-colors"
          >
            <div className="flex items-center gap-2">
              <span
                style={{ backgroundColor: 'var(--studio-accent)' }}
                className="w-2 h-2 rounded-full animate-pulse"
              />
              <span style={{ color: 'var(--studio-text-secondary)' }}>
                Đang ghi nhận lời nói ({transcripts.length} đoạn)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowSubtitle(true)}
              style={{ color: 'var(--studio-accent)' }}
              className="font-medium hover:underline text-[11px] font-['JetBrains_Mono',monospace]"
            >
              [Hiện phụ đề]
            </button>
          </div>
        ) : (
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="w-full rounded-2xl border p-4 space-y-2 transition-colors animate-fade-in"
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
                Bản ghi nhận diện giọng nói tức thì
              </span>
              <div className="flex items-center gap-3">
                <span
                  style={{ color: 'var(--studio-text-muted)' }}
                  className="font-['JetBrains_Mono',monospace] text-[11px]"
                >
                  {transcripts.length} đoạn phát biểu
                </span>
                <button
                  type="button"
                  onClick={() => setShowSubtitle(false)}
                  style={{ color: 'var(--studio-text-muted)' }}
                  className="text-[11px] font-['JetBrains_Mono',monospace] hover:text-[var(--studio-text)]"
                >
                  [Ẩn phụ đề]
                </button>
              </div>
            </div>

            <div className="min-h-[44px] flex items-center">
              {transcripts.length > 0 ? (
                <p
                  style={{ color: 'var(--studio-text)' }}
                  className="text-sm font-medium leading-relaxed italic"
                >
                  “{transcripts[transcripts.length - 1].transcript}”
                  {transcripts[transcripts.length - 1].is_final === false && (
                    <span className="ml-2 text-xs not-italic opacity-60">Đang nhận dạng…</span>
                  )}
                </p>
              ) : (
                <p
                  style={{ color: 'var(--studio-text-muted)' }}
                  className="text-xs italic"
                >
                  Hãy bắt đầu phát biểu trả lời, hệ thống sẽ nhận dạng phụ đề trực tiếp tại đây...
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      {/* 4. BOTTOM FLOATING ACTION COCKPIT */}
      <footer
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
        className="w-full border-t px-6 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-3 transition-colors shrink-0"
      >
        <div className="flex items-center gap-3 text-xs">
          <span
            style={{ color: 'var(--studio-text-muted)' }}
            className="hidden md:inline font-['JetBrains_Mono',monospace] text-[11px]"
          >
            Nhấn <kbd className="px-1.5 py-0.5 rounded border border-current text-[10px]">Phím cách</kbd> để sang câu tiếp theo
          </span>
        </div>

        {/* Primary Next Action */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          {/* Ask AI Followup */}
          <Button
            variant="outline"
            size="lg"
            onClick={handleFollowup}
            disabled={isLoadingFollowup || transcripts.length === 0}
            icon={isLoadingFollowup ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            style={{
              borderColor: 'var(--studio-accent)',
              backgroundColor: 'var(--studio-surface-subtle)',
              color: 'var(--studio-text)',
            }}
            className="h-11 px-5 font-bold border-2 hover:border-[var(--studio-accent)] hover:bg-[var(--studio-surface-hover)] shadow-sm text-xs sm:text-sm"
            title="Yêu cầu AI hỏi sâu thêm dựa trên câu trả lời vừa phát biểu"
          >
            {isLoadingFollowup ? 'AI đang suy nghĩ...' : 'Hỏi sâu thêm'}
          </Button>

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
