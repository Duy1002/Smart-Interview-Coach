import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  BellOff,
  Bot,
  Check,
  ChevronRight,
  Clock,
  Gauge,
  Lightbulb,
  Mic,
  RefreshCw,
  Square,
  Volume2,
  VolumeX,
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
  onQuestionChange?: (questionIndex: number) => void;
}

const MAX_FOLLOWUPS_PER_QUESTION = 2;
let hasCompletedLiveOnboarding = false;

type OnboardingTargetKey = 'question' | 'mic' | 'controls' | 'actions';
type OnboardingPlacement = 'bottom' | 'bottom-start' | 'bottom-end' | 'top-end';

const LIVE_ONBOARDING_STEPS: {
  title: string;
  description: string;
  target: OnboardingTargetKey;
  placement: OnboardingPlacement;
}[] = [
  {
    title: '1. AI đặt câu hỏi & Gợi ý trả lời',
    description:
      'AI sẽ đọc to câu hỏi. Bạn cứ nhìn thẳng camera và trả lời tự nhiên — nếu bí ý có thể bấm nút "Gợi ý trả lời" ngay phía trên câu hỏi để xem nhanh vài ý chính.',
    target: 'question',
    placement: 'bottom',
  },
  {
    title: '2. Thu âm tự động · Không cần bấm nút',
    description:
      'Hệ thống chỉ bắt đầu ghi nhận lời nói khi bạn kết thúc hướng dẫn. Nhãn ở góc trên bên trái khung hình sẽ báo "Đã ghi nhận lời nói" sau mỗi đoạn bạn nói.',
    target: 'mic',
    placement: 'bottom-start',
  },
  {
    title: '3. Tùy chỉnh giọng đọc & Cảnh báo',
    description:
      'Bật/tắt giọng AI tự động đọc câu hỏi hoặc chuyển sang "Chế độ Yên tĩnh" bất cứ lúc nào nếu bạn muốn ẩn các cảnh báo trên màn hình.',
    target: 'controls',
    placement: 'bottom-end',
  },
  {
    title: '4. Hỏi sâu thêm hoặc Chuyển câu',
    description:
      'Trả lời xong, bạn có thể bấm "Hỏi sâu thêm" (tối đa 2 lần mỗi câu) để AI đào sâu, hoặc bấm "Câu tiếp theo" / phím Space để sang câu mới.',
    target: 'actions',
    placement: 'top-end',
  },
];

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
    thresholds,
    isWindowDeviated,
    onAiSpeakingChange,
    onQuestionChange,
  } = props;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const questionAreaRef = useRef<HTMLDivElement | null>(null);
  const micPillRef = useRef<HTMLDivElement | null>(null);
  const topControlsRef = useRef<HTMLDivElement | null>(null);
  const bottomActionsRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [spotlightRect, setSpotlightRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [followupQuestion, setFollowupQuestion] = useState<string | null>(null);
  const [followupCount, setFollowupCount] = useState(0);
  const [previousFollowups, setPreviousFollowups] = useState<string[]>([]);
  const [questionStartTranscriptCount, setQuestionStartTranscriptCount] = useState(0);
  const [justCapturedSpeech, setJustCapturedSpeech] = useState(false);
  const prevTranscriptCountRef = useRef(transcripts.length);
  const [onboardingStep, setOnboardingStep] = useState<number | null>(() =>
    hasCompletedLiveOnboarding ? null : 0
  );
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isLoadingFollowup, setIsLoadingFollowup] = useState(false);
  const [isTtsLoading, setIsTtsLoading] = useState(false);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsAudioCtxRef = useRef<AudioContext | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const micUnmuteTimerRef = useRef<number | null>(null);
  const onAiSpeakingChangeRef = useRef(onAiSpeakingChange);
  onAiSpeakingChangeRef.current = onAiSpeakingChange;

  const stopSpeaking = () => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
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
  };

  const finishPlaybackWithEchoGuard = () => {
    setIsTtsLoading(false);
    setIsAiSpeaking(false);
  };

  const speakText = async (text: string, preferFullWav = false) => {
    const clean = text.trim();
    if (!clean) return;
    stopSpeaking();

    const controller = new AbortController();
    ttsAbortRef.current = controller;
    setIsTtsLoading(true);
    setIsAiSpeaking(true);

    try {
      // 1. Native <audio> path (0% mid-sentence stutter): used for cached items & all static scenario questions
      const cachedUrl = getCachedSpeechUrl(clean);
      if (cachedUrl || preferFullWav) {
        const url = cachedUrl || (await ensureSpeechUrl(clean, controller.signal));
        if (controller.signal.aborted) return;
        if (!url) {
          setIsTtsLoading(false);
          setIsAiSpeaking(false);
          return;
        }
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
      if (controller.signal.aborted) return;
      if (!response.body) {
        setIsTtsLoading(false);
        setIsAiSpeaking(false);
        return;
      }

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
      await new Promise<void>((resolve) => {
        if (remainingMs <= 0) {
          resolve();
          return;
        }
        const timer = window.setTimeout(resolve, remainingMs);
        controller.signal.addEventListener(
          'abort',
          () => {
            window.clearTimeout(timer);
            resolve();
          },
          { once: true }
        );
      });
      if (controller.signal.aborted) return;
      if (ttsAudioCtxRef.current === ctx) {
        ctx.close().catch(() => {});
        ttsAudioCtxRef.current = null;
      }
      finishPlaybackWithEchoGuard();
    } catch {
      if (!controller.signal.aborted) {
        setIsTtsLoading(false);
        setIsAiSpeaking(false);
      }
    }
  };

  // Single source of truth synchronizing UI mic-mute status with App/backend ai_turn state
  const shouldMuteMic = onboardingStep !== null || isAiSpeaking || isLoadingFollowup;
  useEffect(() => {
    if (micUnmuteTimerRef.current) {
      window.clearTimeout(micUnmuteTimerRef.current);
      micUnmuteTimerRef.current = null;
    }
    if (shouldMuteMic) {
      onAiSpeakingChangeRef.current?.(true);
      return;
    }
    // Short 250ms echo-tail guard before re-opening mic stream to STT
    micUnmuteTimerRef.current = window.setTimeout(() => {
      onAiSpeakingChangeRef.current?.(false);
      micUnmuteTimerRef.current = null;
    }, 250);
    return () => {
      if (micUnmuteTimerRef.current) {
        window.clearTimeout(micUnmuteTimerRef.current);
        micUnmuteTimerRef.current = null;
      }
    };
  }, [shouldMuteMic]);

  // Cleanup active TTS playback on unmount
  useEffect(() => {
    return () => {
      stopSpeaking();
      onAiSpeakingChangeRef.current?.(false);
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

  // Clear active follow-up & hint popover & mark a new answer turn when advancing to a new interview question
  useEffect(() => {
    setFollowupQuestion(null);
    setFollowupCount(0);
    setPreviousFollowups([]);
    setQuestionStartTranscriptCount(transcripts.length);
    setShowHint(false);
    onQuestionChange?.(currentIdx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIdx]);

  // Brief visual confirmation whenever a speech segment is captured (no distracting subtitle text)
  useEffect(() => {
    if (transcripts.length > prevTranscriptCountRef.current) {
      setJustCapturedSpeech(true);
      const timer = window.setTimeout(() => setJustCapturedSpeech(false), 1600);
      prevTranscriptCountRef.current = transcripts.length;
      return () => window.clearTimeout(timer);
    }
    prevTranscriptCountRef.current = transcripts.length;
  }, [transcripts.length]);

  const finishOnboarding = () => {
    hasCompletedLiveOnboarding = true;
    setOnboardingStep(null);
    setSpotlightRect(null);
  };

  useLayoutEffect(() => {
    if (onboardingStep === null) {
      setSpotlightRect(null);
      return;
    }

    const step = LIVE_ONBOARDING_STEPS[onboardingStep];
    if (!step) {
      setSpotlightRect(null);
      return;
    }

    const updateSpotlight = () => {
      const targetMap: Record<OnboardingTargetKey, HTMLDivElement | null> = {
        question: questionAreaRef.current,
        mic: micPillRef.current,
        controls: topControlsRef.current,
        actions: bottomActionsRef.current,
      };
      const el = targetMap[step.target];
      if (!el) {
        setSpotlightRect(null);
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        setSpotlightRect(null);
        return;
      }
      const pad = step.target === 'mic' || step.target === 'controls' ? 6 : 8;
      const nextRect = {
        top: Math.round(Math.max(4, rect.top - pad)),
        left: Math.round(Math.max(4, rect.left - pad)),
        width: Math.round(rect.width + pad * 2),
        height: Math.round(rect.height + pad * 2),
      };
      setSpotlightRect((prev) => {
        if (
          prev &&
          Math.abs(prev.top - nextRect.top) < 1 &&
          Math.abs(prev.left - nextRect.left) < 1 &&
          Math.abs(prev.width - nextRect.width) < 1 &&
          Math.abs(prev.height - nextRect.height) < 1
        ) {
          return prev;
        }
        return nextRect;
      });
    };

    updateSpotlight();
    const rafId = window.requestAnimationFrame(updateSpotlight);
    window.addEventListener('resize', updateSpotlight);
    window.addEventListener('scroll', updateSpotlight, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateSpotlight);
      window.removeEventListener('scroll', updateSpotlight, true);
    };
  }, [onboardingStep]);

  // Auto-speak active question (wait until first-time 3-step guide finishes)
  const activeSpokenText = followupQuestion || questions[currentIdx]?.text || '';
  const isStaticQuestion = !followupQuestion;
  useEffect(() => {
    if (onboardingStep !== null) return;
    if (!ttsEnabled) {
      stopSpeaking();
      return;
    }
    if (activeSpokenText) {
      void speakText(activeSpokenText, isStaticQuestion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSpokenText, isStaticQuestion, ttsEnabled, onboardingStep]);
  const [cameraError, setCameraError] = useState(false);
  const [micSilentSeconds, setMicSilentSeconds] = useState(0);
  const [micPermissionError, setMicPermissionError] = useState(false);
  const [micCheckFeedback, setMicCheckFeedback] = useState<'ok' | 'blocked' | null>(null);
  const [dismissedIssuesKey, setDismissedIssuesKey] = useState<string | null>(null);

  // Timer
  useEffect(() => {
    const t = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // N17: Monitor microphone silence or hardware mute (paused while onboarding, AI is thinking, or AI is speaking)
  const isMicPaused = shouldMuteMic;
  useEffect(() => {
    if (!isConnected || isMicPaused) {
      setMicSilentSeconds(0);
      return;
    }
    if (audioLevel > 2) {
      setMicSilentSeconds(0);
      setMicPermissionError(false);
      setMicCheckFeedback(null);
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
      if (onboardingStep !== null) return;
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
  }, [currentIdx, questions.length, onFinish, onboardingStep]);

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
  const isEyeDeviated = !shouldMuteMic && (isWindowDeviated || deviationSeconds >= triggerSec);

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
  const isSpeakingFast = alertsEnabled && ((latestWpm !== null && latestWpm > 185) || activeAlert?.code === 'WPM_TOO_FAST');
  const isSpeakingSlow = alertsEnabled && ((latestWpm !== null && latestWpm < 90 && audioLevel > 15) || activeAlert?.code === 'WPM_TOO_SLOW');

  let ambientBorderColor = 'var(--studio-border)';
  let ambientBoxShadow = '0 16px 40px rgba(0,0,0,0.3)';
  let ambientInnerGlow = 'none';

  // Ambient Peripheral Cues (Calm Technology: responds immediately to live pacing/gaze deviations in Mode B, completely off in Mode A)
  if (alertsEnabled && (activeAlert?.category === 'vision' || isEyeDeviated)) {
    // Soft Rose Glow for head pose deviation
    ambientBorderColor = '#f43f5e';
    ambientBoxShadow = '0 0 28px rgba(244, 63, 94, 0.35)';
    ambientInnerGlow = 'inset 0 0 36px rgba(244, 63, 94, 0.18)';
  } else if (alertsEnabled && (activeAlert?.category === 'speech' || isSpeakingFast || isSpeakingSlow)) {
    // Soft Amber Glow for fast/slow speech pace or filler burst
    ambientBorderColor = '#f59e0b';
    ambientBoxShadow = '0 0 28px rgba(245, 158, 11, 0.35)';
    ambientInnerGlow = 'inset 0 0 36px rgba(245, 158, 11, 0.18)';
  }

  const currentTurnTranscripts = transcripts.slice(questionStartTranscriptCount);
  const currentTurnAnswer = currentTurnTranscripts.map((t) => t.transcript).join(' ').trim();
  const currentTurnWords = currentTurnAnswer ? currentTurnAnswer.split(/\s+/).length : 0;
  const canRequestFollowup =
    Boolean(currentQ) && !isLoadingFollowup && followupCount < MAX_FOLLOWUPS_PER_QUESTION && currentTurnWords >= 2;

  // Followup LLM: immediately lock mic while waiting for AI so silence/chatter doesn't pollute WPM/transcript
  const handleFollowup = async () => {
    if (!canRequestFollowup || !currentQ) return;
    stopSpeaking();
    setIsLoadingFollowup(true);
    try {
      const res = await generateFollowup({
        current_question: followupQuestion || currentQ.text,
        candidate_answer: currentTurnAnswer,
        scenario,
        previous_followups: previousFollowups,
      });
      if (res.followup_question) {
        setShowHint(false);
        setFollowupQuestion(res.followup_question);
        setPreviousFollowups((prev) => [...prev, res.followup_question!]);
        setFollowupCount((c) => c + 1);
        setQuestionStartTranscriptCount(transcripts.length);
      }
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
    const micSystemAction =
      micCheckFeedback === 'blocked' || micPermissionError
        ? 'Trình duyệt đang chặn micro — hãy bấm biểu tượng cài đặt bên trái thanh địa chỉ để bật lại.'
        : micCheckFeedback === 'ok'
          ? '✓ Quyền micro đang bật — hãy thử nói to hơn hoặc kiểm tra nút tắt tiếng trên tai nghe.'
          : 'Hãy kiểm tra micro có đang tắt tiếng không; hệ thống sẽ tự ghi nhận lại khi có âm thanh.';

    activeIssues.push({
      code: 'MIC_UNAVAILABLE',
      priority: 2,
      severity: 'warning',
      what: 'Chưa nghe thấy giọng nói từ micro',
      systemAction: micSystemAction,
      userActions: [
        { label: 'Kiểm tra micro', actionKey: 'check_mic' },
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

  if (cameraError) {
    activeIssues.push({
      code: 'VISION_UNRELIABLE',
      priority: 4,
      severity: 'info',
      what: 'Camera chưa sẵn sàng',
      systemAction: 'Không truy cập được camera. Hãy kiểm tra quyền camera trong trình duyệt; ghi âm giọng nói vẫn hoạt động bình thường.',
      timestampMs: Date.now(),
    });
  }

  const hasBlockingIssue = activeIssues.some((i) => i.priority <= 2);
  const issuesKey = activeIssues.map((i) => i.code).join(',');

  useEffect(() => {
    if (!issuesKey && dismissedIssuesKey !== null) {
      setDismissedIssuesKey(null);
    }
  }, [issuesKey, dismissedIssuesKey]);

  const handleIssueAction = async (actionKey: IssueActionKey) => {
    if (actionKey === 'reconnect') {
      await onReconnect();
    } else if (actionKey === 'check_mic') {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        s.getTracks().forEach((t) => t.stop());
        setMicPermissionError(false);
        setMicCheckFeedback('ok');
      } catch {
        setMicPermissionError(true);
        setMicCheckFeedback('blocked');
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

          {questions.length > 0 && (
            <span
              style={{
                backgroundColor: 'var(--studio-surface-subtle)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-text-secondary)',
              }}
              className="font-['JetBrains_Mono',monospace] tabular-nums text-xs px-2.5 py-0.5 rounded-md border"
            >
              Câu {currentIdx + 1}/{questions.length}
            </span>
          )}
        </div>

        {/* Global Toolbar Controls */}
        <div className="flex items-center gap-2">
          <div ref={topControlsRef} className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const next = !ttsEnabled;
                setTtsEnabled(next);
                if (!next) stopSpeaking();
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
          </div>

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

      {/* N17: Floating System Issue Banner pinned below Top Bar (zero layout shift & zero top clipping) */}
      {activeIssues.length > 0 && dismissedIssuesKey !== issuesKey && (
        <div className="fixed top-[54px] left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-2xl z-40 shadow-xl">
          <SystemIssueBanner
            issues={activeIssues}
            onAction={handleIssueAction}
            onDismiss={() => setDismissedIssuesKey(issuesKey)}
          />
        </div>
      )}

      {/* 2. CENTER IMMERSIVE STAGE: CÂU HỎI & HERO VIDEO LỚN TRUNG TÂM */}
      <main className="max-w-5xl mx-auto w-full flex-1 min-h-0 flex flex-col justify-center items-center px-5 pt-12 pb-2.5 gap-3 overflow-y-auto">
        {/* QUESTION PROMPT AREA (Swaps in-place when AI Follow-up is active; on-demand keyword chips) */}
        <div
          ref={questionAreaRef}
          className="relative text-center space-y-2 shrink-0 w-full max-w-3xl flex flex-col justify-center"
        >
          <div className="inline-flex items-center justify-center gap-2 flex-wrap">
            {followupQuestion && (
              <>
                <span
                  style={{
                    backgroundColor: 'var(--studio-accent)',
                    color: '#FFFFFF',
                  }}
                  className="text-xs font-medium px-2.5 py-0.5 rounded-md inline-flex items-center gap-1.5"
                >
                  <Bot size={12} />
                  <span>Câu hỏi đào sâu ({followupCount}/{MAX_FOLLOWUPS_PER_QUESTION})</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFollowupQuestion(null);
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
            )}

            {/* TTS Playback Control */}
            {isAiSpeaking ? (
              <button
                type="button"
                onClick={() => stopSpeaking()}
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

            {/* On-demand Keyword Hint Toggle (1-row scannable chips directly under question) */}
            {!followupQuestion && ((currentQ?.keywords && currentQ.keywords.length > 0) || currentQ?.hint) && (
              <button
                type="button"
                onClick={() => setShowHint((prev) => !prev)}
                aria-expanded={showHint}
                style={{
                  backgroundColor: showHint ? 'var(--studio-badge-bg)' : 'var(--studio-surface-subtle)',
                  borderColor: showHint ? 'var(--studio-badge-border)' : 'var(--studio-border)',
                  color: showHint ? 'var(--studio-badge-text)' : 'var(--studio-text-secondary)',
                }}
                className="text-xs font-medium px-2.5 py-0.5 rounded-md border hover:text-[var(--studio-text)] transition-colors inline-flex items-center gap-1"
                title="Hiện hoặc ẩn từ khóa gợi nhớ ý chính"
              >
                <Lightbulb size={12} />
                <span>{showHint ? 'Ẩn gợi ý' : 'Gợi ý trả lời'}</span>
              </button>
            )}
          </div>

          <h2
            style={{ color: 'var(--studio-text)' }}
            className="text-lg sm:text-xl lg:text-2xl font-bold tracking-tight leading-snug"
          >
            {followupQuestion || currentQ?.text || 'Đang tải câu hỏi phỏng vấn...'}
          </h2>

          {/* Concise 1-row centered Keyword Chips (keeps candidate eye-line aligned with camera) */}
          {showHint && !followupQuestion && ((currentQ?.keywords && currentQ.keywords.length > 0) || currentQ?.hint) && (
            <div
              role="region"
              aria-label="Từ khóa gợi ý"
              className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5 animate-fade-in"
            >
              {(currentQ?.keywords && currentQ.keywords.length > 0
                ? currentQ.keywords
                : [currentQ.hint]
              ).map((kw) => (
                <span
                  key={kw}
                  style={{
                    backgroundColor: 'var(--studio-badge-bg)',
                    borderColor: 'var(--studio-badge-border)',
                    color: 'var(--studio-badge-text)',
                  }}
                  className="text-[11px] font-medium px-2.5 py-0.5 rounded-full border"
                >
                  {kw}
                </span>
              ))}
            </div>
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

            {/* Over-video HUD: Single Unified Mic + Status Pill (Calm Technology: 1 focal anchor at top-left) */}
            <div ref={micPillRef} className="absolute top-3 left-3 z-20">
              {onboardingStep !== null ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-['JetBrains_Mono',monospace] bg-slate-900/85 text-slate-300 px-3 py-1 rounded-full border border-slate-500/40 backdrop-blur-md">
                  <Mic size={12} className="text-slate-400" />
                  Tạm dừng ghi âm · Đang xem hướng dẫn
                </span>
              ) : isLoadingFollowup ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-['JetBrains_Mono',monospace] bg-indigo-950/85 text-indigo-300 px-3 py-1 rounded-full border border-indigo-500/40 backdrop-blur-md">
                  <RefreshCw size={12} className="animate-spin" />
                  AI đang nghĩ câu hỏi · Tạm ngắt mic
                </span>
              ) : isAiSpeaking ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-['JetBrains_Mono',monospace] bg-sky-950/85 text-sky-300 px-3 py-1 rounded-full border border-sky-500/40 backdrop-blur-md">
                  <Volume2 size={12} className="animate-pulse" />
                  AI đang hỏi · Tạm ngắt mic
                </span>
              ) : justCapturedSpeech ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-['JetBrains_Mono',monospace] bg-cyan-950/90 text-cyan-300 px-3 py-1 rounded-full border border-cyan-500/50 backdrop-blur-md transition-all">
                  <Check size={12} />
                  Đã ghi nhận lời nói
                </span>
              ) : (
                <div className="inline-flex items-center gap-2 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full border border-white/10 text-[11px] font-['JetBrains_Mono',monospace] text-white">
                  <Mic size={13} className={audioLevel > 15 ? 'text-emerald-400' : 'text-slate-400'} />
                  <AudioVisualizer level={audioLevel} isRecording={isConnected} />
                  <span className="text-slate-200">
                    Đang nghe
                  </span>
                </div>
              )}
            </div>

            {/* Over-video HUD: Exception-only Speed Alert (Mode B only; hidden when within normal pace) */}
            {alertsEnabled && latestWpm !== null && (isSpeakingFast || isSpeakingSlow) && (
              <div
                className={`absolute top-3 right-3 z-20 flex items-center gap-1.5 text-xs font-['JetBrains_Mono',monospace] backdrop-blur-md px-3 py-1 rounded-full border transition-all ${
                  isSpeakingFast
                    ? 'bg-amber-950/85 border-amber-500 text-amber-300'
                    : 'bg-sky-950/85 border-sky-500 text-sky-300'
                }`}
              >
                <Gauge size={13} className={isSpeakingFast ? 'text-amber-400' : 'text-sky-400'} />
                <span>{latestWpm} từ/phút</span>
                <span className="text-[10px] font-bold ml-0.5">
                  {isSpeakingFast ? '(Hơi nhanh)' : '(Hơi chậm)'}
                </span>
              </div>
            )}

            {/* Over-video HUD: Filler Word Tag (Mode B only, auto-hides after 2.5s) */}
            {alertsEnabled && recentFillerInfo && (
              <div className="absolute top-12 right-3 z-20 animate-fade-in flex items-center gap-1.5 text-xs font-['JetBrains_Mono',monospace] bg-amber-950/90 border border-amber-500 text-amber-300 backdrop-blur-md px-3 py-1 rounded-full shadow-lg">
                <span>⚡ Từ đệm: "{recentFillerInfo.word}"</span>
              </div>
            )}

            {/* Over-video HUD: Exception-only Gaze Alert (Mode B only; hidden when looking at camera) */}
            {alertsEnabled && (!landmarksReliable || isEyeDeviated) && (
              <div className="absolute bottom-3 left-3 z-20">
                <span
                  className={`text-xs px-3 py-1 rounded-xl backdrop-blur-md font-['JetBrains_Mono',monospace] border transition-all ${
                    !landmarksReliable
                      ? 'bg-amber-950/80 text-amber-300 border-amber-800'
                      : 'bg-rose-950/80 text-rose-300 border-rose-800'
                  }`}
                >
                  {!landmarksReliable
                    ? `⚠ Chưa nhận rõ khuôn mặt${trackingStatusMessage ? `: ${trackingStatusMessage.replace(/^Tạm thời không đo được:?\s*/i, '')}` : ''}`
                    : `⚠ Đang quay mặt đi (${deviationSeconds.toFixed(1)}s/${triggerSec.toFixed(0)}s)`}
                </span>
              </div>
            )}
          </div>
        </div>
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
          {followupCount >= MAX_FOLLOWUPS_PER_QUESTION ? (
            <span
              style={{ color: 'var(--studio-accent)' }}
              className="text-xs font-medium"
            >
              {currentIdx < questions.length - 1 ? (
                <>
                  Câu hỏi nối tiếp cuối của mục này — trả lời xong bấm{' '}
                  <strong>Câu tiếp theo</strong> (hoặc{' '}
                  <kbd className="px-1.5 py-0.5 rounded border border-current text-[11px] font-['JetBrains_Mono',monospace]">
                    Space
                  </kbd>
                  )
                </>
              ) : (
                <>
                  Câu hỏi nối tiếp cuối — trả lời xong bấm{' '}
                  <strong>Hoàn thành phỏng vấn</strong>
                </>
              )}
            </span>
          ) : (
            <span
              style={{ color: 'var(--studio-text-muted)' }}
              className="hidden md:inline text-xs"
            >
              Nhấn{' '}
              <kbd className="px-1.5 py-0.5 rounded border border-current text-[11px] font-['JetBrains_Mono',monospace]">
                Space
              </kbd>{' '}
              để sang câu tiếp theo
            </span>
          )}
        </div>

        {/* Primary Next Action */}
        <div ref={bottomActionsRef} className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
          <Button
            variant="outline"
            size="lg"
            onClick={handleFollowup}
            disabled={!canRequestFollowup}
            icon={isLoadingFollowup ? <RefreshCw size={14} className="animate-spin" /> : undefined}
            style={{
              borderColor: 'var(--studio-border-strong)',
              backgroundColor: 'var(--studio-surface-subtle)',
              color: 'var(--studio-text)',
            }}
            className="h-10 px-4 font-semibold rounded-lg border hover:bg-[var(--studio-surface-hover)] text-xs sm:text-sm"
            title={
              followupCount >= MAX_FOLLOWUPS_PER_QUESTION
                ? 'Đã đạt tối đa 2 câu hỏi sâu cho câu này — hãy chuyển sang câu tiếp theo'
                : currentTurnWords < 2
                  ? 'Hãy trả lời câu hỏi hiện tại trước khi bấm Hỏi sâu thêm'
                  : 'Tạo câu hỏi đào sâu dựa trên câu trả lời vừa phát biểu'
            }
          >
            {isLoadingFollowup
              ? 'Đang tạo câu hỏi...'
              : followupCount >= MAX_FOLLOWUPS_PER_QUESTION
                ? 'Đã hỏi sâu (2/2)'
                : followupCount > 0
                  ? `Hỏi sâu thêm (${followupCount}/${MAX_FOLLOWUPS_PER_QUESTION})`
                  : 'Hỏi sâu thêm'}
          </Button>

          {currentIdx < questions.length - 1 ? (
            <Button
              variant="default"
              size="lg"
              onClick={() => setCurrentIdx((i) => i + 1)}
              icon={<ChevronRight size={17} />}
              style={{ backgroundColor: 'var(--studio-accent)' }}
              className={`h-10 px-5 font-semibold text-white rounded-lg flex-1 sm:flex-none hover:opacity-95 ${
                followupCount >= MAX_FOLLOWUPS_PER_QUESTION && currentTurnWords >= 2
                  ? 'ring-2 ring-blue-400/60'
                  : ''
              }`}
            >
              Câu tiếp theo ({currentIdx + 2}/{questions.length})
            </Button>
          ) : (
            <Button
              variant="default"
              size="lg"
              onClick={onFinish}
              icon={<Check size={17} />}
              className={`h-10 px-6 font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg flex-1 sm:flex-none ${
                followupCount >= MAX_FOLLOWUPS_PER_QUESTION && currentTurnWords >= 2
                  ? 'ring-2 ring-blue-400/60'
                  : ''
              }`}
            >
              Hoàn thành phỏng vấn
            </Button>
          )}
        </div>
      </footer>

      {/* FIRST-TIME 4-STEP LIVE ONBOARDING: SMOOTH SPOTLIGHT COACHMARK TOUR */}
      {onboardingStep !== null && LIVE_ONBOARDING_STEPS[onboardingStep] && (() => {
        const activeStep = LIVE_ONBOARDING_STEPS[onboardingStep];
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
        const cardW = Math.min(390, vw - 24);
        const cardH = popoverRef.current?.offsetHeight || 208;

        const clampLeft = (ideal: number) => Math.max(12, Math.min(vw - cardW - 12, ideal));
        let cardLeft = Math.round((vw - cardW) / 2);
        let cardTop = Math.round((vh - cardH) / 2);
        let arrowStyle: React.CSSProperties | null = null;
        let arrowBorderClass = '';

        if (spotlightRect) {
          const targetCenterX = spotlightRect.left + spotlightRect.width / 2;
          if (activeStep.placement === 'bottom') {
            cardTop = Math.round(Math.min(vh - cardH - 12, spotlightRect.top + spotlightRect.height + 14));
            cardLeft = Math.round(clampLeft(targetCenterX - cardW / 2));
            const arrowLeft = Math.max(20, Math.min(cardW - 30, targetCenterX - cardLeft - 5));
            arrowStyle = { top: -6, left: arrowLeft };
            arrowBorderClass = 'border-t border-l';
          } else if (activeStep.placement === 'bottom-start') {
            cardTop = Math.round(Math.min(vh - cardH - 12, spotlightRect.top + spotlightRect.height + 14));
            cardLeft = Math.round(clampLeft(spotlightRect.left));
            const arrowLeft = Math.max(20, Math.min(cardW - 30, targetCenterX - cardLeft - 5));
            arrowStyle = { top: -6, left: arrowLeft };
            arrowBorderClass = 'border-t border-l';
          } else if (activeStep.placement === 'bottom-end') {
            cardTop = Math.round(Math.min(vh - cardH - 12, spotlightRect.top + spotlightRect.height + 14));
            cardLeft = Math.round(clampLeft(spotlightRect.left + spotlightRect.width - cardW));
            const arrowLeft = Math.max(20, Math.min(cardW - 30, targetCenterX - cardLeft - 5));
            arrowStyle = { top: -6, left: arrowLeft };
            arrowBorderClass = 'border-t border-l';
          } else {
            cardTop = Math.round(Math.max(12, spotlightRect.top - cardH - 14));
            cardLeft = Math.round(clampLeft(spotlightRect.left + spotlightRect.width - cardW));
            const arrowLeft = Math.max(20, Math.min(cardW - 30, targetCenterX - cardLeft - 5));
            arrowStyle = { bottom: -6, left: arrowLeft };
            arrowBorderClass = 'border-b border-r';
          }
        }

        const spotlightRadius = activeStep.target === 'mic' ? 20 : 14;

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Hướng dẫn nhanh phòng phỏng vấn"
            className={`fixed inset-0 z-50 ${spotlightRect ? '' : 'bg-black/70 backdrop-blur-sm'}`}
          >
            {/* Static SVG mask cutout + GPU opacity fade-in ring (zero sliding/morphing over live webcam + MediaPipe) */}
            {spotlightRect && (
              <>
                <svg
                  aria-hidden="true"
                  className="fixed inset-0 h-full w-full pointer-events-none"
                >
                  <defs>
                    <mask id="studio-spotlight-mask">
                      <rect x="0" y="0" width="100%" height="100%" fill="white" />
                      <rect
                        x={spotlightRect.left}
                        y={spotlightRect.top}
                        width={spotlightRect.width}
                        height={spotlightRect.height}
                        rx={spotlightRadius}
                        ry={spotlightRadius}
                        fill="black"
                      />
                    </mask>
                  </defs>
                  <rect
                    x="0"
                    y="0"
                    width="100%"
                    height="100%"
                    fill="rgba(2, 6, 23, 0.74)"
                    mask="url(#studio-spotlight-mask)"
                  />
                </svg>
                <motion.div
                  key={`ring-${onboardingStep}`}
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  style={{
                    position: 'fixed',
                    top: spotlightRect.top,
                    left: spotlightRect.left,
                    width: spotlightRect.width,
                    height: spotlightRect.height,
                    borderRadius: spotlightRadius,
                    border: '2px solid var(--studio-accent)',
                    boxShadow: '0 0 0 4px rgba(59, 130, 246, 0.25)',
                  }}
                  className="pointer-events-none"
                />
              </>
            )}

            {/* Anchored coachmark popover */}
            <motion.div
              key={`card-${onboardingStep}`}
              ref={popoverRef}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              style={{
                position: 'fixed',
                top: cardTop,
                left: cardLeft,
                width: cardW,
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-accent)',
              }}
              className="rounded-2xl border p-5 space-y-4 shadow-2xl"
            >
              {arrowStyle && (
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    ...arrowStyle,
                    width: 10,
                    height: 10,
                    transform: 'rotate(45deg)',
                    backgroundColor: 'var(--studio-surface)',
                    borderColor: 'var(--studio-accent)',
                  }}
                  className={arrowBorderClass}
                />
              )}

              <div className="flex items-center justify-between gap-2">
                <span
                  style={{ color: 'var(--studio-accent)' }}
                  className="text-[11px] font-bold font-['JetBrains_Mono',monospace] uppercase tracking-wider"
                >
                  Hướng dẫn nhanh ({onboardingStep + 1}/{LIVE_ONBOARDING_STEPS.length})
                </span>
                <button
                  type="button"
                  onClick={finishOnboarding}
                  style={{ color: 'var(--studio-text-muted)' }}
                  className="text-xs hover:text-[var(--studio-text)]"
                >
                  Bỏ qua
                </button>
              </div>

              <div className="space-y-2">
                <h3 style={{ color: 'var(--studio-text)' }} className="text-base font-bold">
                  {activeStep.title}
                </h3>
                <p style={{ color: 'var(--studio-text-secondary)' }} className="text-xs sm:text-sm leading-relaxed">
                  {activeStep.description}
                </p>
              </div>

              {/* Step dots */}
              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-1.5">
                  {LIVE_ONBOARDING_STEPS.map((_, idx) => (
                    <span
                      key={idx}
                      style={{
                        backgroundColor: idx === onboardingStep ? 'var(--studio-accent)' : 'var(--studio-border-strong)',
                      }}
                      className="h-1.5 w-5 rounded-full transition-colors"
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {onboardingStep > 0 && (
                    <button
                      type="button"
                      onClick={() => setOnboardingStep((s) => (s !== null && s > 0 ? s - 1 : 0))}
                      style={{
                        borderColor: 'var(--studio-border)',
                        color: 'var(--studio-text-secondary)',
                      }}
                      className="px-3 py-1.5 rounded-lg border text-xs font-medium hover:text-[var(--studio-text)]"
                    >
                      Quay lại
                    </button>
                  )}
                  {onboardingStep < LIVE_ONBOARDING_STEPS.length - 1 ? (
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => setOnboardingStep((s) => (s !== null ? s + 1 : 0))}
                      style={{ backgroundColor: 'var(--studio-accent)' }}
                      className="text-white px-4"
                    >
                      Tiếp theo
                    </Button>
                  ) : (
                    <Button
                      variant="default"
                      size="sm"
                      onClick={finishOnboarding}
                      style={{ backgroundColor: 'var(--studio-accent)' }}
                      className="text-white px-4"
                    >
                      Bắt đầu trả lời
                    </Button>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        );
      })()}
    </div>
  );
};
