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
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { IssueActionKey, Question, RealtimeAlert, SessionMode, SpeechSegment, SystemIssue } from '../../../types';
import { ConnectionStatus } from '../../../hooks/useInterviewSession';
import { useRecentWpm } from '../../../hooks/useRecentWpm';
import {
  ensureSpeechUrl,
  fetchSpeechStream,
  generateFollowup,
  getCachedSpeechUrl,
  prefetchSpeech,
} from '../../../services/api';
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
  onAiSpeakingChange?: (speaking: boolean) => void;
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
    onAiSpeakingChange,
  } = props;

  const { theme } = useStudioTheme();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [showSubtitle, setShowSubtitle] = useState(false);
  const [followupQuestion, setFollowupQuestion] = useState<string | null>(null);
  const [followupSource, setFollowupSource] = useState<string | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isTtsLoading, setIsTtsLoading] = useState(false);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioCtxRef = useRef<AudioContext | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsResumeTimerRef = useRef<number | null>(null);

  const stopSpeaking = (immediateUnmute = true) => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (ttsResumeTimerRef.current) {
      window.clearTimeout(ttsResumeTimerRef.current);
      ttsResumeTimerRef.current = null;
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.onended = null;
      ttsAudioRef.current.onerror = null;
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
      ttsAudioRef.current = null;
    }
    if (ttsAudioCtxRef.current) {
      ttsAudioCtxRef.current.close().catch(() => {});
      ttsAudioCtxRef.current = null;
    }
    setIsTtsLoading(false);
    setIsAiSpeaking(false);
    if (immediateUnmute) {
      onAiSpeakingChange?.(false);
    }
  };

  const finishPlaybackWithEchoGuard = () => {
    setIsTtsLoading(false);
    setIsAiSpeaking(false);
    // Short 250ms echo-tail guard before re-opening mic stream to STT
    ttsResumeTimerRef.current = window.setTimeout(() => {
      onAiSpeakingChange?.(false);
      ttsResumeTimerRef.current = null;
    }, 250);
  };

  const speakText = async (text: string, preferFullWav = false) => {
    const clean = text.trim();
    if (!clean) return;
    stopSpeaking(false);

    const controller = new AbortController();
    ttsAbortRef.current = controller;
    setIsTtsLoading(true);
    setIsAiSpeaking(true);
    onAiSpeakingChange?.(true);

    try {
      // 1. Native <audio> path (0% mid-sentence stutter): used for cached items & all static scenario questions
      const cachedUrl = getCachedSpeechUrl(clean);
      if (cachedUrl || preferFullWav) {
        const url = cachedUrl || (await ensureSpeechUrl(clean, controller.signal));
        if (controller.signal.aborted || !url) return;
        const audio = new Audio(url);
        ttsAudioRef.current = audio;
        audio.onended = finishPlaybackWithEchoGuard;
        audio.onerror = finishPlaybackWithEchoGuard;
        setIsTtsLoading(false);
        await audio.play();
        return;
      }

      // 2. Streaming path for dynamic AI follow-ups: 1.35s jitter pre-buffer + micro-fade prevents CPU underruns
      const { response, sampleRate } = await fetchSpeechStream(clean, controller.signal);
      if (controller.signal.aborted || !response.body) return;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ sampleRate });
      ttsAudioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-18, ctx.currentTime);
      compressor.knee.setValueAtTime(12, ctx.currentTime);
      compressor.ratio.setValueAtTime(3, ctx.currentTime);
      compressor.attack.setValueAtTime(0.005, ctx.currentTime);
      compressor.release.setValueAtTime(0.15, ctx.currentTime);
      compressor.connect(ctx.destination);

      const reader = response.body.getReader();
      let leftover = new Uint8Array(0);
      const prebufferQueue: Float32Array[] = [];
      let prebufferSamples = 0;
      const PREBUFFER_TARGET_SAMPLES = Math.floor(sampleRate * 1.35); // 1.35s buffer absorbs CPU spikes across 4-5s sentences
      let playbackStarted = false;
      let nextStartTime = 0;

      const scheduleChunk = (samples: Float32Array) => {
        if (samples.length === 0) return;
        const now = ctx.currentTime;
        const isResync = nextStartTime < now + 0.005;
        if (isResync && samples.length > 256) {
          // 5ms soft fade-in on resync so any rare CPU hiccup never clicks
          const fadeLen = Math.min(240, Math.floor(samples.length / 4));
          for (let i = 0; i < fadeLen; i++) {
            samples[i] *= i / fadeLen;
          }
        }
        const audioBuffer = ctx.createBuffer(1, samples.length, sampleRate);
        audioBuffer.getChannelData(0).set(samples);

        const src = ctx.createBufferSource();
        src.buffer = audioBuffer;
        src.connect(compressor);

        const startAt = isResync ? now + 0.04 : nextStartTime;
        src.start(startAt);
        nextStartTime = startAt + audioBuffer.duration;
      };

      const flushPrebuffer = () => {
        if (playbackStarted || prebufferQueue.length === 0) return;
        playbackStarted = true;
        setIsTtsLoading(false);
        nextStartTime = ctx.currentTime + 0.06;
        for (const buf of prebufferQueue) {
          scheduleChunk(buf);
        }
        prebufferQueue.length = 0;
        prebufferSamples = 0;
      };

      while (true) {
        const { done, value } = await reader.read();
        if (controller.signal.aborted) return;
        if (done) break;
        if (!value || value.length === 0) continue;

        const combined = new Uint8Array(leftover.length + value.length);
        combined.set(leftover, 0);
        combined.set(value, leftover.length);

        const usableBytes = combined.length - (combined.length % 2);
        leftover = combined.slice(usableBytes);
        if (usableBytes === 0) continue;

        const sampleCount = usableBytes / 2;
        const int16 = new Int16Array(combined.buffer, combined.byteOffset, sampleCount);
        const floatChunk = new Float32Array(sampleCount);
        for (let i = 0; i < sampleCount; i++) {
          floatChunk[i] = int16[i] / 32768;
        }

        if (!playbackStarted) {
          prebufferQueue.push(floatChunk);
          prebufferSamples += sampleCount;
          if (prebufferSamples >= PREBUFFER_TARGET_SAMPLES) {
            flushPrebuffer();
          }
        } else {
          scheduleChunk(floatChunk);
        }
      }

      // Flush any short utterance smaller than 500ms
      flushPrebuffer();

      const remainingMs = Math.max(0, (nextStartTime - ctx.currentTime) * 1000);
      ttsResumeTimerRef.current = window.setTimeout(() => {
        if (ttsAudioCtxRef.current === ctx) {
          ctx.close().catch(() => {});
          ttsAudioCtxRef.current = null;
        }
        finishPlaybackWithEchoGuard();
      }, remainingMs);
    } catch {
      if (!controller.signal.aborted) {
        setIsTtsLoading(false);
        setIsAiSpeaking(false);
        onAiSpeakingChange?.(false);
      }
    }
  };

  // Cleanup active TTS playback on unmount
  useEffect(() => {
    return () => {
      stopSpeaking(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pre-fetch next question audio in background while candidate is answering current question
  useEffect(() => {
    if (!ttsEnabled || isAiSpeaking) return;
    const nextText = questions[currentIdx + 1]?.text;
    if (nextText) {
      void prefetchSpeech(nextText);
    }
  }, [currentIdx, questions, ttsEnabled, isAiSpeaking]);

  // Clear active follow-up & mark a new answer turn when advancing to a new interview question
  useEffect(() => {
    setFollowupQuestion(null);
    setFollowupSource(null);
    if (!ttsEnabled) {
      onAiSpeakingChange?.(true);
      onAiSpeakingChange?.(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIdx]);

  // Auto-speak active question (full WAV from disk cache, 0% stutter) or dynamic follow-up (buffered stream)
  const activeSpokenText = followupQuestion || questions[currentIdx]?.text || '';
  const isStaticQuestion = !followupQuestion;
  useEffect(() => {
    if (!ttsEnabled) {
      stopSpeaking(true);
      return;
    }
    if (activeSpokenText) {
      void speakText(activeSpokenText, isStaticQuestion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSpokenText, isStaticQuestion, ttsEnabled]);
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

  // N17: Monitor microphone silence or hardware mute (paused while AI is thinking or speaking)
  const isMicPaused = isAiSpeaking || isLoadingFollowup;
  useEffect(() => {
    if (!isConnected || isMicPaused) {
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
  }, [audioLevel, isConnected, isMicPaused]);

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

  // Followup LLM: immediately lock mic while waiting for AI so silence/chatter doesn't pollute WPM/transcript
  const handleFollowup = async () => {
    if (!currentQ || isLoadingFollowup) return;
    stopSpeaking(false);
    setIsLoadingFollowup(true);
    onAiSpeakingChange?.(true);
    let handedOffToTts = false;
    try {
      const fullAnswer = transcripts.map((t) => t.transcript).join(' ');
      const res = await generateFollowup({
        current_question: currentQ.text,
        candidate_answer: fullAnswer,
        scenario,
      });
      if (res.followup_question) {
        handedOffToTts = ttsEnabled;
        setFollowupQuestion(res.followup_question);
        setFollowupSource(res.model?.replace('models/', '') || res.source || 'AI');
      }
    } catch {
      // Keep calm
    } finally {
      setIsLoadingFollowup(false);
      if (!handedOffToTts) {
        onAiSpeakingChange?.(false);
      }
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

      {/* 1. TOP BAR */}
      <header
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
        className="px-5 py-2 flex items-center justify-between border-b shrink-0"
      >
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className={`inline-flex rounded-full h-2 w-2 ${isConnected ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            <span
              style={{ color: 'var(--studio-text)' }}
              className="text-xs font-semibold"
            >
              {isConnected ? 'Phiên phỏng vấn' : 'Mất kết nối'}
            </span>
          </div>

          <div style={{ backgroundColor: 'var(--studio-border)' }} className="h-3 w-[1px]" />

          <span
            style={{
              backgroundColor: 'var(--studio-surface-subtle)',
              borderColor: 'var(--studio-border)',
              color: 'var(--studio-text-secondary)',
            }}
            className="font-['JetBrains_Mono',monospace] tabular-nums text-xs px-2.5 py-0.5 rounded-md border flex items-center gap-1.5"
          >
            <Clock size={12} style={{ color: 'var(--studio-text-muted)' }} />
            <span>{formatTime(elapsed)}</span>
          </span>
        </div>

        {/* Global Toolbar Controls */}
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const next = !ttsEnabled;
              setTtsEnabled(next);
              if (!next) stopSpeaking(true);
            }}
            icon={ttsEnabled ? <Volume2 size={13} className="text-sky-400" /> : <VolumeX size={13} />}
            style={{ color: 'var(--studio-text-secondary)' }}
            className="text-xs hover:text-[var(--studio-text)]"
            title="Bật hoặc tắt giọng AI tự động đọc câu hỏi"
          >
            {ttsEnabled ? 'Đọc câu hỏi' : 'Tắt giọng AI'}
          </Button>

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
                  className="text-xs font-medium px-2.5 py-0.5 rounded-md inline-flex items-center gap-1.5"
                >
                  <Bot size={12} />
                  <span>
                    Câu hỏi đào sâu · Câu {currentIdx + 1}/{questions.length}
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
                  className="text-xs font-medium px-2.5 py-0.5 rounded-md border hover:text-[var(--studio-text)] transition-colors"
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
                className="text-xs font-medium px-2.5 py-0.5 rounded-md border"
              >
                Câu {currentIdx + 1} / {questions.length} · {currentQ?.topic || 'Chuyên môn'}
              </span>
            )}

            {/* TTS Playback Control */}
            {isAiSpeaking ? (
              <button
                type="button"
                onClick={() => stopSpeaking(true)}
                className="text-xs font-medium px-2.5 py-0.5 rounded-md border border-sky-500/40 bg-sky-950/60 text-sky-300 hover:bg-sky-900/70 transition-colors inline-flex items-center gap-1.5"
                title="Ngắt giọng AI và mở micro ngay để trả lời"
              >
                <Volume2 size={12} />
                <span>{isTtsLoading ? 'Đang tải giọng...' : 'Bỏ qua & Trả lời ngay'}</span>
              </button>
            ) : (
              activeSpokenText && (
                <button
                  type="button"
                  onClick={() => void speakText(activeSpokenText, isStaticQuestion)}
                  style={{
                    backgroundColor: 'var(--studio-surface-subtle)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-text-secondary)',
                  }}
                  className="text-xs font-medium px-2.5 py-0.5 rounded-md border hover:text-[var(--studio-text)] transition-colors inline-flex items-center gap-1"
                  title="Nghe lại câu hỏi hiện tại"
                >
                  <Volume2 size={12} />
                  <span>Nghe lại</span>
                </button>
              )
            )}
          </div>

          <h2
            style={{ color: 'var(--studio-text)' }}
            className="text-lg sm:text-xl lg:text-2xl font-bold tracking-tight leading-snug"
          >
            {followupQuestion || currentQ?.text || 'Đang tải câu hỏi phỏng vấn...'}
          </h2>

          {!followupQuestion && currentQ?.hint && (
            <p
              style={{ color: 'var(--studio-text-muted)' }}
              className="text-xs max-w-2xl mx-auto line-clamp-1"
              title={currentQ.hint}
            >
              Gợi ý: {currentQ.hint}
            </p>
          )}
        </div>

        {/* HERO CAMERA 16:9 */}
        <div className="w-full flex items-center justify-center shrink-0">
          <div
            style={{
              borderColor: ambientBorderColor,
              boxShadow: ambientBoxShadow,
            }}
            className="relative w-full max-w-[720px] aspect-video max-h-[52vh] rounded-xl overflow-hidden bg-black border-2 transition-all duration-500 group"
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

              {/* Minimal Listening / Mic-Gate Status Pill */}
              <div className="pointer-events-auto flex items-center gap-2">
                {isLoadingFollowup ? (
                  <span className="text-[11px] font-['JetBrains_Mono',monospace] bg-indigo-950/85 text-indigo-300 px-2.5 py-1 rounded-xl border border-indigo-500/40 flex items-center gap-1.5">
                    <RefreshCw size={12} className="animate-spin" />
                    AI đang nghĩ câu hỏi · Tạm ngắt mic
                  </span>
                ) : isAiSpeaking ? (
                  <span className="text-[11px] font-['JetBrains_Mono',monospace] bg-sky-950/85 text-sky-300 px-2.5 py-1 rounded-xl border border-sky-500/40 flex items-center gap-1.5">
                    <Volume2 size={12} className="animate-pulse" />
                    AI đang hỏi · Tạm ngắt mic
                  </span>
                ) : (
                  <span className="text-[11px] font-['JetBrains_Mono',monospace] bg-black/60 text-emerald-400 px-2.5 py-1 rounded-xl border border-white/10 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Đang lắng nghe
                  </span>
                )}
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

        {/* 3. SUBTITLE STREAM (Aligned to camera width) */}
        {!showSubtitle ? (
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="w-full max-w-[720px] rounded-xl border px-4 py-2 flex items-center justify-between text-xs"
          >
            <span style={{ color: 'var(--studio-text-secondary)' }}>
              Đang ghi nhận lời nói ({transcripts.length} đoạn)
            </span>
            <button
              type="button"
              onClick={() => setShowSubtitle(true)}
              style={{ color: 'var(--studio-badge-text)' }}
              className="font-medium hover:underline text-xs"
            >
              Hiện phụ đề
            </button>
          </div>
        ) : (
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="w-full max-w-[720px] rounded-xl border p-3.5 space-y-1.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--studio-text-secondary)' }} className="font-medium">
                Phụ đề trực tiếp ({transcripts.length} đoạn)
              </span>
              <button
                type="button"
                onClick={() => setShowSubtitle(false)}
                style={{ color: 'var(--studio-text-muted)' }}
                className="text-xs hover:text-[var(--studio-text)]"
              >
                Ẩn phụ đề
              </button>
            </div>

            <div className="min-h-[36px] flex items-center">
              {transcripts.length > 0 ? (
                <p
                  style={{ color: 'var(--studio-text)' }}
                  className="text-sm leading-relaxed"
                >
                  “{transcripts[transcripts.length - 1].transcript}”
                  {transcripts[transcripts.length - 1].is_final === false && (
                    <span className="ml-2 text-xs opacity-60">Đang nhận dạng…</span>
                  )}
                </p>
              ) : (
                <p
                  style={{ color: 'var(--studio-text-muted)' }}
                  className="text-xs"
                >
                  Hãy bắt đầu trả lời, phụ đề sẽ hiển thị tại đây.
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      {/* 4. BOTTOM ACTION BAR */}
      <footer
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
        }}
        className="w-full border-t px-6 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0"
      >
        <div className="flex items-center gap-3 text-xs">
          <span
            style={{ color: 'var(--studio-text-muted)' }}
            className="hidden md:inline text-xs"
          >
            Nhấn <kbd className="px-1.5 py-0.5 rounded border border-current text-[11px] font-['JetBrains_Mono',monospace]">Space</kbd> để sang câu tiếp theo
          </span>
        </div>

        {/* Primary Next Action */}
        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
          <Button
            variant="outline"
            size="lg"
            onClick={handleFollowup}
            disabled={isLoadingFollowup || transcripts.length === 0}
            icon={isLoadingFollowup ? <RefreshCw size={14} className="animate-spin" /> : undefined}
            style={{
              borderColor: 'var(--studio-border-strong)',
              backgroundColor: 'var(--studio-surface-subtle)',
              color: 'var(--studio-text)',
            }}
            className="h-10 px-4 font-semibold rounded-lg border hover:bg-[var(--studio-surface-hover)] text-xs sm:text-sm"
            title="Tạo câu hỏi đào sâu dựa trên câu trả lời vừa phát biểu"
          >
            {isLoadingFollowup ? 'Đang tạo câu hỏi...' : 'Hỏi sâu thêm'}
          </Button>

          {currentIdx < questions.length - 1 ? (
            <Button
              variant="default"
              size="lg"
              onClick={() => setCurrentIdx((i) => i + 1)}
              icon={<ChevronRight size={17} />}
              style={{ backgroundColor: 'var(--studio-accent)' }}
              className="h-10 px-5 font-semibold text-white rounded-lg flex-1 sm:flex-none hover:opacity-95"
            >
              Câu tiếp theo ({currentIdx + 2}/{questions.length})
            </Button>
          ) : (
            <Button
              variant="default"
              size="lg"
              onClick={onFinish}
              icon={<Check size={17} />}
              className="h-10 px-6 font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg flex-1 sm:flex-none"
            >
              Hoàn thành phỏng vấn
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
};
