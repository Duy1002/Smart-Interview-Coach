import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Info,
  Mic,
  RefreshCw,
  Search,
  UserCheck,
  Wifi,
  X,
  Zap,
  Shield,
} from 'lucide-react';
import { Question, ScenarioSummary, SessionMode } from '../../../types';
import { ConnectionStatus } from '../../../hooks/useInterviewSession';
import { Button } from '../../../components/ui/button';
import { AudioVisualizer } from '../../../components/AudioVisualizer';
import { prefetchSpeech } from '../../../services/api';
import { cn } from '../../../utils/cn';

interface V2LobbyViewProps {
  questions: Question[];
  selectedMode: SessionMode;
  onModeChange: (mode: SessionMode) => void;
  scenarios: ScenarioSummary[];
  selectedScenario: string;
  onScenarioChange: (scenarioId: string) => void;
  onStart: () => void;
  isMediaPipeReady: boolean;
  visionError: string | null;
  calibrateNeutral: () => void;
  neutralCalibrated: boolean;
  audioLevel: number;
  faceDetected: boolean;
  startVideoTracking: (videoEl: HTMLVideoElement) => void;
  stopVideoTracking: () => void;
  scenarioState: 'loading' | 'ready' | 'empty' | 'error';
  questionState: 'loading' | 'ready' | 'empty' | 'error';
  startError: string | null;
  canStart: boolean;
  connectionStatus: ConnectionStatus;
  onReconnect: () => Promise<boolean>;
  activeSittingPosition?: 'center' | 'angled' | 'low_camera' | 'custom';
  applySittingPosition?: (pos: 'center' | 'angled' | 'low_camera') => void;
  activePreset?: 'standard' | 'strict' | 'relaxed' | 'custom';
  setThresholdPreset?: (preset: 'standard' | 'strict' | 'relaxed') => void;
  thresholds?: { yawThreshold: number; pitchThreshold: number; windowSeconds: number; deviationTriggerSeconds: number };
  resetNeutral?: () => void;
}

export const V2LobbyView: React.FC<V2LobbyViewProps> = (props) => {
  const {
    questions,
    selectedMode,
    onModeChange,
    scenarios,
    selectedScenario,
    onScenarioChange,
    onStart,
    isMediaPipeReady,
    calibrateNeutral,
    neutralCalibrated,
    audioLevel,
    faceDetected,
    startVideoTracking,
    stopVideoTracking,
    startError,
    canStart,
    connectionStatus,
    onReconnect,
    activeSittingPosition = 'center',
    applySittingPosition,
    activePreset = 'standard',
    setThresholdPreset,
    thresholds,
    resetNeutral,
  } = props;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [streamReady, setStreamReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [micState, setMicState] = useState<'granted' | 'pending' | 'denied'>('pending');
  const [testAudioLevel, setTestAudioLevel] = useState(0);
  const [showAdvancedPose, setShowAdvancedPose] = useState(false);
  const [justCalibrated, setJustCalibrated] = useState(false);
  const calibratedTimerRef = useRef<number | null>(null);

  const handleCalibrate = () => {
    calibrateNeutral();
    setJustCalibrated(true);
    if (calibratedTimerRef.current) {
      window.clearTimeout(calibratedTimerRef.current);
    }
    calibratedTimerRef.current = window.setTimeout(() => {
      setJustCalibrated(false);
      calibratedTimerRef.current = null;
    }, 2500);
  };

  useEffect(() => {
    return () => {
      if (calibratedTimerRef.current) {
        window.clearTimeout(calibratedTimerRef.current);
      }
    };
  }, []);

  // Mic test & permission setup
  useEffect(() => {
    let active = true;
    let micStream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let animId: number | null = null;

    navigator.mediaDevices?.getUserMedia({ audio: true })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        micStream = stream;
        setMicState('granted');

        try {
          const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioContextClass) {
            audioCtx = new AudioContextClass();
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            const source = audioCtx.createMediaStreamSource(stream);
            source.connect(analyser);

            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            const updateLevel = () => {
              if (!active || !analyser) return;
              analyser.getByteFrequencyData(dataArray);
              let sum = 0;
              for (let i = 0; i < dataArray.length; i++) {
                sum += dataArray[i];
              }
              const avg = sum / dataArray.length;
              const normalized = Math.min(100, Math.round((avg / 128) * 100));
              setTestAudioLevel(normalized);
              animId = requestAnimationFrame(updateLevel);
            };
            updateLevel();
          }
        } catch {
          // AudioContext fallback
        }
      })
      .catch(() => {
        if (active) setMicState('denied');
      });

    return () => {
      active = false;
      if (animId) cancelAnimationFrame(animId);
      audioCtx?.close().catch(() => {});
      micStream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  // Camera preview setup
  useEffect(() => {
    let active = true;
    let localStream: MediaStream | null = null;
    navigator.mediaDevices?.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
      audio: false,
    })
      .then((stream) => {
        localStream = stream;
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
        setStreamReady(true);
      })
      .catch(() => {
        if (active) setCameraError('Vui lòng cấp quyền Camera trên thanh địa chỉ của trình duyệt.');
      });

    return () => {
      active = false;
      localStream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (streamReady && isMediaPipeReady && videoRef.current) {
      startVideoTracking(videoRef.current);
    }
    return () => stopVideoTracking();
  }, [streamReady, isMediaPipeReady, startVideoTracking, stopVideoTracking]);

  const selectedSc = scenarios.find((s) => s.id === selectedScenario);
  const [isScenarioModalOpen, setIsScenarioModalOpen] = useState(false);
  const [scenarioSearch, setScenarioSearch] = useState('');
  const [scenarioCategory, setScenarioCategory] = useState<string>('all');

  useEffect(() => {
    if (!isScenarioModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsScenarioModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isScenarioModalOpen]);

  const [pinnedScenarioIds, setPinnedScenarioIds] = useState<string[]>([]);

  useEffect(() => {
    if (scenarios.length === 0) return;
    setPinnedScenarioIds((prev) => {
      const validIds = prev.filter((id) => scenarios.some((s) => s.id === id));
      if (validIds.length > 0) {
        if (selectedScenario && !validIds.includes(selectedScenario) && scenarios.some((s) => s.id === selectedScenario)) {
          return [selectedScenario, ...validIds.slice(0, 2)];
        }
        return validIds;
      }
      const initial = scenarios.slice(0, 3).map((s) => s.id);
      if (selectedScenario && !initial.includes(selectedScenario) && scenarios.some((s) => s.id === selectedScenario)) {
        return [selectedScenario, ...initial.slice(0, 2)];
      }
      return initial;
    });
  }, [scenarios, selectedScenario]);

  const quickScenarios = useMemo(() => {
    return pinnedScenarioIds
      .map((id) => scenarios.find((s) => s.id === id))
      .filter((s): s is ScenarioSummary => Boolean(s));
  }, [scenarios, pinnedScenarioIds]);

  const scenarioCategories = useMemo(() => {
    const unique = new Set<string>();
    scenarios.forEach((s) => {
      if (s.category) unique.add(s.category);
    });
    return ['all', ...Array.from(unique)];
  }, [scenarios]);

  const filteredScenarios = useMemo(() => {
    const q = scenarioSearch.trim().toLowerCase();
    return scenarios.filter((sc) => {
      const catMatch = scenarioCategory === 'all' || (sc.category || 'Khác') === scenarioCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        sc.title.toLowerCase().includes(q) ||
        sc.target_role.toLowerCase().includes(q) ||
        sc.description.toLowerCase().includes(q) ||
        (sc.category || '').toLowerCase().includes(q)
      );
    });
  }, [scenarios, scenarioCategory, scenarioSearch]);

  // Pre-fetch Question 1 audio silently while candidate is calibrating on Setup screen
  useEffect(() => {
    const firstQ = questions[0]?.text;
    if (firstQ) {
      void prefetchSpeech(firstQ);
    }
  }, [questions]);

  return (
    <div className="w-full flex-1 flex flex-col justify-center px-4 sm:px-6 py-3 max-w-6xl mx-auto space-y-3.5">
      {/* 1. STATUS BAR */}
      <div
        style={{ borderColor: 'var(--studio-border)' }}
        className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b text-xs"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span style={{ color: 'var(--studio-text-muted)' }} className="font-medium">
            Thiết bị:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium border',
                streamReady
                  ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/60'
                  : 'bg-rose-950/50 text-rose-300 border-rose-800/60'
              )}
            >
              <Camera size={12} />
              <span>{streamReady ? 'Camera sẵn sàng' : 'Chờ quyền Camera'}</span>
            </span>

            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  'flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium border',
                  micState === 'granted'
                    ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/60'
                    : 'bg-amber-950/50 text-amber-300 border-amber-800/60'
                )}
              >
                <Mic size={12} />
                <span>{micState === 'granted' ? 'Micro sẵn sàng' : 'Chờ quyền Micro'}</span>
              </span>

              {micState === 'granted' && (
                <div
                  style={{ borderColor: 'var(--studio-border)', backgroundColor: 'var(--studio-surface)' }}
                  className="px-2 py-0.5 rounded-md border flex items-center"
                  title="Thanh đo âm lượng Micro trực tiếp"
                >
                  <AudioVisualizer level={testAudioLevel || audioLevel} isRecording={true} />
                </div>
              )}
            </div>

            <span
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium border',
                connectionStatus === 'connected'
                  ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/60'
                  : 'bg-rose-950/50 text-rose-300 border-rose-800/60'
              )}
            >
              <Wifi size={12} />
              <span>{connectionStatus === 'connected' ? 'Máy chủ đã kết nối' : 'Đang kết nối lại'}</span>
            </span>
          </div>
        </div>

        {connectionStatus !== 'connected' && (
          <Button
            variant="outline"
            size="sm"
            onClick={onReconnect}
            icon={<RefreshCw size={12} />}
            className="text-xs h-7 text-rose-300 border-rose-800/60 bg-rose-950/40 rounded-md"
          >
            Thử kết nối lại
          </Button>
        )}
      </div>

      {(!streamReady || micState !== 'granted') && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-800/50 bg-amber-950/30 text-xs text-amber-200">
          <Info size={14} className="shrink-0 text-amber-400" />
          <span>
            Chưa cấp quyền{' '}
            {!streamReady && micState !== 'granted'
              ? 'Camera và Micro'
              : !streamReady
                ? 'Camera'
                : 'Micro'}
            : hãy bấm biểu tượng cài đặt bên trái thanh địa chỉ trình duyệt (Site settings) để bật quyền, sau đó tải lại trang.
          </span>
        </div>
      )}

      {/* 2. TWO-COLUMN COMPACT WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* LEFT COLUMN (7 COLS): CAMERA PREVIEW + STEP 02 CALIBRATION */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {/* Camera Mirror */}
          <div
            style={{ borderColor: 'var(--studio-border)' }}
            className="relative w-full aspect-video max-h-[340px] rounded-xl overflow-hidden bg-black border"
          >
            <video
              ref={videoRef}
              muted
              playsInline
              className="w-full h-full object-cover transform -scale-x-100"
            />

            {!streamReady && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 text-slate-400 bg-slate-950">
                <Camera size={30} className="text-slate-500" />
                <span className="text-xs">{cameraError || 'Đang mở camera...'}</span>
              </div>
            )}

            {streamReady && (
              <div className="absolute inset-0 p-3 flex flex-col justify-between pointer-events-none">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={cn(
                      'flex items-center gap-1.5 px-2.5 py-1 rounded-md backdrop-blur-md border text-xs font-medium',
                      faceDetected
                        ? 'bg-slate-900/80 text-emerald-300 border-emerald-700/50'
                        : 'bg-slate-900/80 text-amber-300 border-amber-700/50'
                    )}
                  >
                    <Compass size={13} />
                    <span>{faceDetected ? 'Đã nhận diện khuôn mặt' : 'Đưa khuôn mặt vào giữa khung hình'}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pointer-events-auto">
                  <span className="text-xs text-slate-200 bg-slate-900/80 backdrop-blur-md px-2.5 py-1 rounded-md border border-white/10">
                    Ngồi thẳng lưng, nhìn ngang tầm ống kính
                  </span>

                  {faceDetected && (
                    <Button
                      variant={neutralCalibrated ? 'success' : 'default'}
                      size="sm"
                      onClick={handleCalibrate}
                      icon={<UserCheck size={14} />}
                      style={{ backgroundColor: neutralCalibrated ? '#059669' : 'var(--studio-accent)' }}
                      className="text-white h-8 text-xs rounded-lg shadow-sm"
                    >
                      {justCalibrated ? '✓ Đã lưu góc mới' : neutralCalibrated ? 'Đã ghim tư thế' : 'Ghim tư thế'}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Camera Gaze Alignment (Progressive Disclosure) */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="w-full rounded-xl border p-3.5 space-y-2.5 flex-1"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <span style={{ color: 'var(--studio-text)' }} className="text-xs font-semibold block">
                  Bước 1 · Căn chỉnh góc nhìn camera
                </span>
                <p style={{ color: 'var(--studio-text-secondary)' }} className="text-xs leading-snug">
                  Ngồi thoải mái, nhìn thẳng vào webcam rồi bấm <strong>Ghim tư thế</strong> nếu muốn cố định góc ngồi hiện tại.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={cn(
                    'text-[11px] font-medium px-2 py-0.5 rounded-md border transition-colors',
                    justCalibrated
                      ? 'bg-emerald-900/70 text-emerald-200 border-emerald-500/70'
                      : neutralCalibrated
                        ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/60'
                        : 'bg-slate-900/60 text-slate-300 border-slate-700/60'
                  )}
                >
                  {justCalibrated
                    ? '✓ Đã lưu góc ngồi mới'
                    : neutralCalibrated
                      ? '✓ Đã ghim góc ngồi'
                      : 'Đang dùng góc thẳng mặc định'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                onClick={() => setShowAdvancedPose((prev) => !prev)}
                aria-expanded={showAdvancedPose}
                style={{ color: 'var(--studio-badge-text)' }}
                className="text-xs font-medium inline-flex items-center gap-1 hover:underline"
              >
                <span>Tùy chỉnh vị trí & mức nhắc nhở</span>
                <ChevronDown
                  size={14}
                  className={cn('transition-transform duration-200', showAdvancedPose && 'rotate-180')}
                />
              </button>

              {neutralCalibrated && (
                <button
                  type="button"
                  onClick={resetNeutral}
                  style={{ color: 'var(--studio-text-muted)' }}
                  className="text-xs hover:text-[var(--studio-text)]"
                >
                  Khôi phục mặc định
                </button>
              )}
            </div>

            {showAdvancedPose && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1 animate-fade-in">
                {/* Camera placement */}
                <div
                  style={{ backgroundColor: 'var(--studio-surface-subtle)', borderColor: 'var(--studio-border)' }}
                  className="space-y-2 p-2.5 rounded-lg border"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--studio-text-secondary)' }} className="text-[11px] font-medium">
                      Vị trí đặt camera
                    </span>
                    <button
                      type="button"
                      onClick={handleCalibrate}
                      disabled={!faceDetected}
                      title={
                        activeSittingPosition === 'custom'
                          ? 'Đang dùng góc tự đo · Bấm lại để đo góc hiện tại'
                          : 'Đo và lưu góc đầu hiện tại của bạn làm chuẩn'
                      }
                      style={{
                        backgroundColor: justCalibrated
                          ? '#065F46'
                          : activeSittingPosition === 'custom'
                            ? 'var(--studio-accent)'
                            : 'var(--studio-surface)',
                        borderColor: justCalibrated
                          ? '#10B981'
                          : activeSittingPosition === 'custom'
                            ? 'var(--studio-accent)'
                            : 'var(--studio-border-strong)',
                        color:
                          justCalibrated || activeSittingPosition === 'custom'
                            ? '#FFFFFF'
                            : 'var(--studio-text)',
                      }}
                      className="text-[11px] font-medium py-0.5 px-2.5 rounded border hover:opacity-95 transition-colors disabled:opacity-40"
                    >
                      {justCalibrated
                        ? '✓ Đã lưu góc'
                        : activeSittingPosition === 'custom'
                          ? '✓ Góc tự đo'
                          : 'Đo góc hiện tại'}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'center', label: 'Trước mặt', title: 'Ngồi thẳng đối diện webcam (0°, 0°)' },
                        { id: 'angled', label: 'Đặt lệch bên', title: 'Webcam hoặc màn hình đặt chếch một bên (~18°)' },
                        { id: 'low_camera', label: 'Dưới tầm mắt', title: 'Laptop đặt thấp dưới tầm mắt (~-12°)' },
                      ] as const
                    ).map((pos) => {
                      const active = activeSittingPosition === pos.id;
                      return (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => applySittingPosition?.(pos.id)}
                          title={pos.title}
                          style={{
                            backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-surface)',
                            borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                            color: active ? '#fff' : 'var(--studio-text-secondary)',
                          }}
                          className="py-1.5 px-1.5 rounded-md border text-center text-[11px] font-medium transition-colors"
                        >
                          {pos.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Alert sensitivity */}
                <div
                  style={{ backgroundColor: 'var(--studio-surface-subtle)', borderColor: 'var(--studio-border)' }}
                  className="space-y-2 p-2.5 rounded-lg border"
                >
                  <span style={{ color: 'var(--studio-text-secondary)' }} className="text-[11px] font-medium block">
                    Mức độ nhắc khi quay mặt đi
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'standard', label: 'Vừa phải', title: 'Khuyên dùng: cho phép quay đầu nhẹ tự nhiên (±25°/±20°)' },
                        { id: 'strict', label: 'Nghiêm ngặt', title: 'Nhắc sớm khi hơi quay mặt khỏi webcam (±18°/±15°)' },
                        { id: 'relaxed', label: 'Thoải mái', title: 'Cho phép cử động đầu rộng hơn khi suy nghĩ (±30°/±25°)' },
                      ] as const
                    ).map((preset) => {
                      const active = activePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setThresholdPreset?.(preset.id)}
                          title={preset.title}
                          style={{
                            backgroundColor: active ? 'var(--studio-accent)' : 'var(--studio-surface)',
                            borderColor: active ? 'var(--studio-accent)' : 'var(--studio-border)',
                            color: active ? '#fff' : 'var(--studio-text-secondary)',
                          }}
                          className="py-1.5 px-1.5 rounded-md border text-center text-[11px] font-medium transition-colors"
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                  <p style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] leading-snug">
                    {activePreset === 'strict'
                      ? 'Nhắc ngay nếu bạn quay mặt khỏi ống kính hơn 5 giây (phù hợp luyện phỏng vấn nghiêm túc).'
                      : activePreset === 'relaxed'
                        ? 'Cho phép quay đầu thoải mái hơn để suy nghĩ hoặc nhìn ghi chú ngắn.'
                        : 'Khuyên dùng: nhắc khi quay mặt khỏi camera liên tục hơn 5 giây.'}
                  </p>
                </div>

                <p style={{ color: 'var(--studio-text-muted)' }} className="sm:col-span-2 text-[11px] leading-snug">
                  Hệ thống ước lượng hướng nhìn dựa trên góc quay đầu để tham khảo, không đo chính xác chuyển động con ngươi mắt.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (5 COLS): STEP 01 SCENARIO + STEP 03 MODE + START CTA */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-3">
          {/* Step 1: Scenario */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="rounded-xl border p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span style={{ color: 'var(--studio-text)' }} className="text-xs font-semibold">
                  Bước 2 · Chọn kịch bản phỏng vấn
                </span>
                {questions.length > 0 && (
                  <span
                    style={{ color: 'var(--studio-text-muted)' }}
                    className="text-[11px] font-['JetBrains_Mono',monospace] tabular-nums"
                  >
                    ({questions.length} câu)
                  </span>
                )}
              </div>

              {scenarios.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsScenarioModalOpen(true)}
                  style={{ color: 'var(--studio-accent)' }}
                  className="inline-flex items-center gap-1 text-xs font-semibold hover:underline shrink-0"
                >
                  <span>Xem tất cả ({scenarios.length})</span>
                  <ChevronRight size={13} />
                </button>
              )}
            </div>

            {quickScenarios.length > 0 ? (
              <div className="space-y-1.5">
                {quickScenarios.map((sc) => {
                  const isSelected = sc.id === selectedScenario;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => onScenarioChange(sc.id)}
                      style={{
                        backgroundColor: isSelected ? 'var(--studio-surface-hover)' : 'var(--studio-surface-subtle)',
                        borderColor: isSelected ? 'var(--studio-accent)' : 'var(--studio-border)',
                      }}
                      className="w-full text-left px-3 py-2.5 rounded-lg transition-colors border flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3
                            style={{ color: 'var(--studio-text)' }}
                            className="text-sm font-semibold leading-snug truncate"
                          >
                            {sc.title}
                          </h3>
                          {sc.category && (
                            <span
                              style={{ color: 'var(--studio-text-muted)' }}
                              className="text-[10px] font-medium shrink-0 hidden sm:inline"
                            >
                              · {sc.category}
                            </span>
                          )}
                        </div>
                        <span
                          style={{ color: 'var(--studio-text-muted)' }}
                          className="text-xs block truncate mt-0.5"
                        >
                          {sc.target_role}
                        </span>
                      </div>

                      <div
                        style={{
                          borderColor: isSelected ? 'var(--studio-accent)' : 'var(--studio-border-strong)',
                          backgroundColor: isSelected ? 'var(--studio-accent)' : 'transparent',
                        }}
                        className="h-4 w-4 rounded-full border flex items-center justify-center text-white shrink-0"
                      >
                        {isSelected && <Check size={10} strokeWidth={3} />}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs py-2">
                Đang tải danh sách kịch bản...
              </p>
            )}
          </div>

          {/* Step 3: Feedback Mode */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="rounded-xl border p-4 space-y-2.5"
          >
            <span style={{ color: 'var(--studio-text)' }} className="text-xs font-semibold block">
              Bước 3 · Chế độ phản hồi
            </span>

            <div
              style={{
                backgroundColor: 'var(--studio-surface-subtle)',
                borderColor: 'var(--studio-border)',
              }}
              className="grid grid-cols-2 gap-1 p-1 rounded-lg border"
            >
              <button
                type="button"
                onClick={() => onModeChange('B')}
                style={{
                  backgroundColor: selectedMode === 'B' ? 'var(--studio-accent)' : 'transparent',
                  color: selectedMode === 'B' ? '#fff' : 'var(--studio-text-secondary)',
                }}
                className="py-2 px-2 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5"
              >
                <Zap size={13} />
                <span>Cảnh báo (Mode B)</span>
              </button>

              <button
                type="button"
                onClick={() => onModeChange('A')}
                style={{
                  backgroundColor: selectedMode === 'A' ? 'var(--studio-accent)' : 'transparent',
                  color: selectedMode === 'A' ? '#fff' : 'var(--studio-text-secondary)',
                }}
                className="py-2 px-2 text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5"
              >
                <Shield size={13} />
                <span>Yên tĩnh (Mode A)</span>
              </button>
            </div>

            <p style={{ color: 'var(--studio-text-secondary)' }} className="text-xs leading-relaxed">
              {selectedMode === 'B'
                ? 'Nhắc nhở nhẹ nhàng, có giới hạn tần suất khi nói quá nhanh, lặp từ đệm hoặc lệch hướng đầu.'
                : 'Ẩn toàn bộ chỉ số và cảnh báo trong lúc trả lời; chỉ tổng hợp báo cáo sau khi kết thúc.'}
            </p>
          </div>

          {/* Primary Start Action */}
          <div>
            <Button
              variant="default"
              size="lg"
              onClick={onStart}
              disabled={!canStart || !streamReady}
              style={{ backgroundColor: 'var(--studio-accent)' }}
              className="w-full h-12 text-sm font-semibold hover:opacity-95 text-white rounded-xl flex items-center justify-center gap-2 transition-opacity"
            >
              <span>Bắt đầu phỏng vấn</span>
              <ArrowRight size={17} />
            </Button>

            {startError && (
              <p className="text-xs text-rose-400 text-center mt-2">{startError}</p>
            )}
          </div>
        </div>
      </div>

      {/* SCENARIO PICKER MODAL (Hick's Law: Categorized & Searchable) */}
      {isScenarioModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chọn kịch bản phỏng vấn"
          onClick={() => setIsScenarioModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
          >
            {/* Modal Header */}
            <div
              style={{ borderColor: 'var(--studio-border)' }}
              className="px-5 py-4 border-b flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5">
                <h2 style={{ color: 'var(--studio-text)' }} className="text-base font-bold">
                  Chọn kịch bản phỏng vấn
                </h2>
                <span
                  style={{
                    backgroundColor: 'var(--studio-surface-subtle)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-text-secondary)',
                  }}
                  className="px-2 py-0.5 rounded-full border text-[11px] font-['JetBrains_Mono',monospace]"
                >
                  {scenarios.length} bộ câu hỏi
                </span>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                title="Đóng"
                onClick={() => setIsScenarioModalOpen(false)}
                style={{ color: 'var(--studio-text-muted)' }}
                className="p-1.5 rounded-lg hover:bg-[var(--studio-surface-hover)] hover:text-[var(--studio-text)] transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Search & Category Filter */}
            <div
              style={{ borderColor: 'var(--studio-border)' }}
              className="px-5 py-3 border-b space-y-2.5"
            >
              <div className="relative">
                <Search
                  size={14}
                  style={{ color: 'var(--studio-text-muted)' }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="search"
                  autoFocus
                  value={scenarioSearch}
                  onChange={(e) => setScenarioSearch(e.target.value)}
                  placeholder="Tìm ngành, vị trí hoặc kỹ năng (VD: Backend, Vi mạch, AI, HR)..."
                  style={{
                    backgroundColor: 'var(--studio-surface-subtle)',
                    borderColor: 'var(--studio-border)',
                    color: 'var(--studio-text)',
                  }}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border text-xs outline-none focus:border-[var(--studio-accent)]"
                />
              </div>

              {scenarioCategories.length > 2 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {scenarioCategories.map((cat) => {
                    const isActive = scenarioCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setScenarioCategory(cat)}
                        style={{
                          backgroundColor: isActive ? 'var(--studio-accent)' : 'var(--studio-surface-subtle)',
                          color: isActive ? '#FFFFFF' : 'var(--studio-text-secondary)',
                          borderColor: isActive ? 'var(--studio-accent)' : 'var(--studio-border)',
                        }}
                        className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors"
                      >
                        {cat === 'all' ? 'Tất cả' : cat}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Scenario Cards Grid */}
            <div className="p-5 overflow-y-auto">
              {filteredScenarios.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredScenarios.map((sc) => {
                    const isSelected = sc.id === selectedScenario;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => {
                          setPinnedScenarioIds((prev) => {
                            if (prev.includes(sc.id)) return prev;
                            return [sc.id, ...prev.slice(0, 2)];
                          });
                          onScenarioChange(sc.id);
                          setScenarioSearch('');
                          setIsScenarioModalOpen(false);
                        }}
                        style={{
                          backgroundColor: isSelected
                            ? 'var(--studio-surface-hover)'
                            : 'var(--studio-surface-subtle)',
                          borderColor: isSelected ? 'var(--studio-accent)' : 'var(--studio-border)',
                        }}
                        className={cn(
                          'text-left p-3.5 rounded-xl border transition-all space-y-2 flex flex-col justify-between hover:border-[var(--studio-accent)]',
                          isSelected && 'ring-1 ring-blue-500/40'
                        )}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              style={{ color: 'var(--studio-accent)' }}
                              className="text-[10px] font-bold uppercase tracking-wider"
                            >
                              {sc.category || 'Chuyên ngành'}
                            </span>
                            <div className="flex items-center gap-2">
                              <span
                                style={{ color: 'var(--studio-text-muted)' }}
                                className="text-[10px] font-['JetBrains_Mono',monospace]"
                              >
                                {sc.question_count} câu
                              </span>
                              <div
                                style={{
                                  borderColor: isSelected
                                    ? 'var(--studio-accent)'
                                    : 'var(--studio-border-strong)',
                                  backgroundColor: isSelected ? 'var(--studio-accent)' : 'transparent',
                                }}
                                className="h-4 w-4 rounded-full border flex items-center justify-center text-white shrink-0"
                              >
                                {isSelected && <Check size={10} strokeWidth={3} />}
                              </div>
                            </div>
                          </div>

                          <h3
                            style={{ color: 'var(--studio-text)' }}
                            className="text-sm font-semibold leading-snug"
                          >
                            {sc.title}
                          </h3>

                          <p
                            style={{ color: 'var(--studio-text-muted)' }}
                            className="text-[11px] font-medium truncate"
                          >
                            {sc.target_role}
                          </p>
                        </div>

                        {sc.description && (
                          <p
                            style={{ color: 'var(--studio-text-secondary)' }}
                            className="text-xs leading-relaxed line-clamp-2 pt-1"
                          >
                            {sc.description}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p style={{ color: 'var(--studio-text-muted)' }} className="text-xs text-center py-8">
                  Không tìm thấy kịch bản phù hợp với “{scenarioSearch}”.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
