import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  Compass,
  Mic,
  RefreshCw,
  UserCheck,
  Wifi,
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
                      onClick={calibrateNeutral}
                      icon={<UserCheck size={14} />}
                      style={{ backgroundColor: neutralCalibrated ? '#059669' : 'var(--studio-accent)' }}
                      className="text-white h-8 text-xs rounded-lg shadow-sm"
                    >
                      {neutralCalibrated ? 'Đã ghim mốc tư thế' : 'Lấy mốc tư thế'}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Posture & Thresholds */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="w-full rounded-xl border p-3.5 space-y-2.5 flex-1"
          >
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--studio-text)' }} className="text-xs font-semibold">
                Bước 2 · Tư thế ngồi & ngưỡng góc đầu
              </span>
              <span style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] font-['JetBrains_Mono',monospace] tabular-nums">
                {neutralCalibrated ? 'Đã ghim mốc' : 'Mặc định (0°, 0°)'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {/* Sitting position */}
              <div
                style={{ backgroundColor: 'var(--studio-surface-subtle)', borderColor: 'var(--studio-border)' }}
                className="space-y-2 p-2.5 rounded-lg border"
              >
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--studio-text-secondary)' }} className="text-[11px] font-medium">
                    Vị trí ngồi
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={calibrateNeutral}
                      disabled={!faceDetected}
                      style={{ borderColor: 'var(--studio-border-strong)', color: 'var(--studio-text)' }}
                      className="text-[11px] py-0.5 px-2 rounded border bg-[var(--studio-surface)] hover:bg-[var(--studio-surface-hover)] transition-colors disabled:opacity-40"
                    >
                      Đo góc hiện tại
                    </button>
                    {neutralCalibrated && (
                      <button
                        type="button"
                        onClick={resetNeutral}
                        style={{ color: 'var(--studio-text-muted)' }}
                        className="text-[11px] py-0.5 px-1.5 hover:text-[var(--studio-text)]"
                      >
                        Đặt lại
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'center', label: 'Chính diện', title: 'Ngồi thẳng trực diện webcam (0°, 0°)' },
                      { id: 'angled', label: 'Lệch góc', title: 'Camera/laptop lệch một bên bàn (~18°)' },
                      { id: 'low_camera', label: 'Cam thấp', title: 'Laptop để thấp (~-12°)' },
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

              {/* Angle thresholds */}
              <div
                style={{ backgroundColor: 'var(--studio-surface-subtle)', borderColor: 'var(--studio-border)' }}
                className="space-y-2 p-2.5 rounded-lg border"
              >
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--studio-text-secondary)' }} className="text-[11px] font-medium">
                    Độ nhạy góc đầu
                  </span>
                  <span style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] font-['JetBrains_Mono',monospace] tabular-nums">
                    ±{thresholds?.yawThreshold || 25}° / ±{thresholds?.pitchThreshold || 20}°
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'standard', label: 'Tiêu chuẩn', title: 'Yaw 25°, Pitch 20°' },
                      { id: 'strict', label: 'Khắt khe', title: 'Yaw 18°, Pitch 15°' },
                      { id: 'relaxed', label: 'Linh hoạt', title: 'Yaw 30°, Pitch 25°' },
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
              </div>
            </div>
            <p style={{ color: 'var(--studio-text-muted)' }} className="text-[11px] leading-snug">
              Ước lượng hướng đầu (Head Pose) làm ngưỡng tham khảo hướng nhìn về camera, không thay thế thiết bị eye-tracking chuyên dụng.
            </p>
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
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--studio-text)' }} className="text-xs font-semibold">
                Bước 1 · Chọn kịch bản phỏng vấn
              </span>
              <span
                style={{ color: 'var(--studio-text-muted)' }}
                className="text-xs font-['JetBrains_Mono',monospace] tabular-nums"
              >
                {questions.length > 0 ? `${questions.length} câu hỏi` : ''}
              </span>
            </div>

            <div className="space-y-2">
              {scenarios.map((sc) => {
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
                    className="w-full text-left p-3 rounded-lg transition-colors border flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <h3
                        style={{ color: 'var(--studio-text)' }}
                        className="text-sm font-semibold leading-snug"
                      >
                        {sc.title}
                      </h3>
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
                ? 'Nhắc nhở có giới hạn tần suất (cooldown) khi nói quá nhanh, lặp từ đệm hoặc lệch hướng đầu.'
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
    </div>
  );
};
