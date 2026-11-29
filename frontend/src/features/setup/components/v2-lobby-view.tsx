import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Camera,
  Check,
  Compass,
  Mic,
  RefreshCw,
  Sparkles,
  UserCheck,
  Video,
  Wifi,
  Zap,
  Shield,
  CircleDot,
} from 'lucide-react';
import { Question, ScenarioSummary, SessionMode } from '../../../types';
import { ConnectionStatus } from '../../../hooks/useInterviewSession';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { AudioVisualizer } from '../../../components/AudioVisualizer';
import { useStudioTheme } from '../../../context/ThemeContext';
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

  const { theme } = useStudioTheme();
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

  return (
    <div className="w-full flex-1 flex flex-col justify-center px-4 sm:px-6 py-3 max-w-6xl mx-auto space-y-3.5 animate-fade-in">
      {/* 1. STATUS BAR READINESS PILLS */}
      <div
        style={{ borderColor: 'var(--studio-border)' }}
        className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b text-xs transition-colors"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span
            style={{ color: 'var(--studio-accent)' }}
            className="text-[11px] font-bold tracking-widest uppercase font-['JetBrains_Mono',monospace]"
          >
            TRẠNG THÁI THIẾT BỊ
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-["JetBrains_Mono",monospace] text-[11px] border',
                streamReady
                  ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/50'
                  : 'bg-rose-950/60 text-rose-400 border-rose-800/50'
              )}
            >
              <Camera size={12} />
              <span>{streamReady ? 'Camera OK' : 'Camera chờ'}</span>
            </span>

            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  'flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-["JetBrains_Mono",monospace] text-[11px] border',
                  micState === 'granted'
                    ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/50'
                    : 'bg-amber-950/60 text-amber-400 border-amber-800/50'
                )}
              >
                <Mic size={12} />
                <span>{micState === 'granted' ? 'Micro OK' : 'Cần quyền Mic'}</span>
              </span>

              {micState === 'granted' && (
                <div
                  style={{ borderColor: 'var(--studio-border)' }}
                  className="px-2 py-0.5 rounded-full border bg-black/40 flex items-center"
                  title="Thanh đo âm lượng Micro trực tiếp"
                >
                  <AudioVisualizer level={testAudioLevel || audioLevel} isRecording={true} />
                </div>
              )}
            </div>

            <span
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-["JetBrains_Mono",monospace] text-[11px] border',
                connectionStatus === 'connected'
                  ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/50'
                  : 'bg-rose-950/60 text-rose-400 border-rose-800/50'
              )}
            >
              <Wifi size={12} />
              <span>{connectionStatus === 'connected' ? 'Máy chủ AI: Đã kết nối' : 'Đang kết nối lại'}</span>
            </span>
          </div>
        </div>

        {/* Action Reconnect if needed */}
        {connectionStatus !== 'connected' && (
          <Button
            variant="outline"
            size="sm"
            onClick={onReconnect}
            icon={<RefreshCw size={12} />}
            className="text-xs h-7 text-rose-300 border-rose-800/60 bg-rose-950/40"
          >
            Thử kết nối lại
          </Button>
        )}
      </div>

      {/* 2. TWO-COLUMN COMPACT DESKTOP WORKSPACE (ZERO VERTICAL SCROLL) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* LEFT COLUMN (7 COLS): CAMERA MIRROR + BƯỚC 02 HIỆU CHUẨN */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {/* HERO MIRROR */}
          <div
            style={{
              borderColor: 'var(--studio-border)',
              boxShadow: '0 16px 40px rgba(0,0,0,0.25)',
            }}
            className="relative w-full aspect-video max-h-[340px] rounded-2xl overflow-hidden bg-black border-2 transition-all duration-300 group"
          >
            <video
              ref={videoRef}
              muted
              playsInline
              className="w-full h-full object-cover transform -scale-x-100"
            />

            {/* Video Fallback / Error */}
            {!streamReady && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-400 bg-black">
                <Camera size={36} className="animate-pulse text-blue-500" />
                <span className="text-sm">{cameraError || 'Đang mở webcam studio...'}</span>
              </div>
            )}

            {/* HUD Overlay trên Video */}
            {streamReady && (
              <div className="absolute inset-0 p-3.5 flex flex-col justify-between pointer-events-none">
                {/* Top HUD */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={cn(
                      'flex items-center gap-2 px-3 py-1 rounded-full backdrop-blur-md border text-[11px] font-["JetBrains_Mono",monospace] font-semibold transition-all',
                      faceDetected
                        ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800/60 shadow-lg'
                        : 'bg-amber-950/80 text-amber-300 border-amber-800/60'
                    )}
                  >
                    <Compass size={13} className={faceDetected ? 'text-emerald-400' : 'text-amber-400'} />
                    <span>{faceDetected ? 'TƯ THẾ & HƯỚNG MẶT: SẴN SÀNG' : 'ĐƯA KHUÔN MẶT VÀO GIỮA KHUNG HÌNH'}</span>
                  </div>

                  <div className="px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/10 text-[11px] font-['JetBrains_Mono',monospace] text-white">
                    <span>AI VISION</span>
                  </div>
                </div>

                {/* Bottom HUD */}
                <div className="flex items-center justify-between gap-2 pointer-events-auto">
                  <span className="text-[11px] text-white bg-black/70 backdrop-blur-md px-3 py-1 rounded-xl border border-white/10">
                    Ngồi thẳng lưng, nhìn ngang tầm ống kính
                  </span>

                  {faceDetected && (
                    <Button
                      variant={neutralCalibrated ? 'success' : 'default'}
                      size="sm"
                      onClick={calibrateNeutral}
                      icon={<UserCheck size={14} />}
                      style={{ backgroundColor: neutralCalibrated ? '#10B981' : 'var(--studio-accent)' }}
                      className="shadow-xl text-white h-8 text-xs"
                    >
                      {neutralCalibrated ? '✓ Đã ghim mốc' : 'Lấy mốc tư thế'}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* BƯỚC 02: HIỆU CHUẨN TƯ THẾ & NGƯỠNG THAM KHẢO */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="w-full rounded-2xl border p-3.5 space-y-2.5 transition-colors flex-1"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-blue-400 uppercase tracking-wider font-['JetBrains_Mono',monospace]">
                BƯỚC 02 · HIỆU CHUẨN TƯ THẾ & NGƯỠNG THAM KHẢO
              </span>
              <span className="text-[11px] text-slate-400 font-['JetBrains_Mono',monospace]">
                {neutralCalibrated ? '✓ Đã thiết lập mốc' : 'Mặc định (0°, 0°)'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {/* Cột 1: Vị trí ngồi */}
              <div className="space-y-1.5 p-2.5 rounded-xl bg-black/40 border border-white/5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-300 font-semibold">1. Vị trí ngồi:</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={calibrateNeutral}
                      disabled={!faceDetected}
                      className="text-[10px] py-0.5 px-2 rounded-md bg-indigo-950/80 text-indigo-200 border border-indigo-600 hover:bg-indigo-900 transition-all disabled:opacity-50"
                    >
                      Đo hiện tại
                    </button>
                    {neutralCalibrated && (
                      <button
                        type="button"
                        onClick={resetNeutral}
                        className="text-[10px] py-0.5 px-1.5 rounded-md bg-black/40 text-slate-400 border border-white/10 hover:text-white"
                      >
                        Đặt lại
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => applySittingPosition?.('center')}
                    className={`py-1.5 px-1.5 rounded-lg border text-center text-[11px] transition-all ${
                      activeSittingPosition === 'center'
                        ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500 font-medium'
                        : 'bg-black/50 text-slate-300 border-white/10 hover:bg-black/80'
                    }`}
                    title="Ngồi thẳng trực diện webcam (0°, 0°)"
                  >
                    Chính diện
                  </button>
                  <button
                    type="button"
                    onClick={() => applySittingPosition?.('angled')}
                    className={`py-1.5 px-1.5 rounded-lg border text-center text-[11px] transition-all ${
                      activeSittingPosition === 'angled'
                        ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500 font-medium'
                        : 'bg-black/50 text-slate-300 border-white/10 hover:bg-black/80'
                    }`}
                    title="Camera/laptop lệch một bên bàn (~18°)"
                  >
                    Lệch góc
                  </button>
                  <button
                    type="button"
                    onClick={() => applySittingPosition?.('low_camera')}
                    className={`py-1.5 px-1.5 rounded-lg border text-center text-[11px] transition-all ${
                      activeSittingPosition === 'low_camera'
                        ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500 font-medium'
                        : 'bg-black/50 text-slate-300 border-white/10 hover:bg-black/80'
                    }`}
                    title="Laptop để thấp hoặc tựa lưng ngửa nhẹ (~-12°)"
                  >
                    Cam thấp
                  </button>
                </div>
              </div>

              {/* Cột 2: Ngưỡng tham khảo */}
              <div className="space-y-1.5 p-2.5 rounded-xl bg-black/40 border border-white/5">
                <span className="text-[11px] text-slate-300 font-semibold block">
                  2. Ngưỡng đầu (Yaw {thresholds?.yawThreshold || 25}° / Pitch {thresholds?.pitchThreshold || 20}°):
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setThresholdPreset?.('standard')}
                    className={`py-1.5 px-1.5 rounded-lg border text-center text-[11px] transition-all ${
                      activePreset === 'standard'
                        ? 'bg-blue-950/80 text-blue-300 border-blue-500 font-medium'
                        : 'bg-black/50 text-slate-300 border-white/10 hover:bg-black/80'
                    }`}
                    title="Chuẩn: Yaw 25°, Pitch 20°, Window 6s, Kích hoạt ≥5s"
                  >
                    Chuẩn (25°)
                  </button>
                  <button
                    type="button"
                    onClick={() => setThresholdPreset?.('strict')}
                    className={`py-1.5 px-1.5 rounded-lg border text-center text-[11px] transition-all ${
                      activePreset === 'strict'
                        ? 'bg-blue-950/80 text-blue-300 border-blue-500 font-medium'
                        : 'bg-black/50 text-slate-300 border-white/10 hover:bg-black/80'
                    }`}
                    title="Nghiêm ngặt: Yaw 18°, Pitch 15°, Window 6s, Kích hoạt ≥5s"
                  >
                    Khắt khe (18°)
                  </button>
                  <button
                    type="button"
                    onClick={() => setThresholdPreset?.('relaxed')}
                    className={`py-1.5 px-1.5 rounded-lg border text-center text-[11px] transition-all ${
                      activePreset === 'relaxed'
                        ? 'bg-blue-950/80 text-blue-300 border-blue-500 font-medium'
                        : 'bg-black/50 text-slate-300 border-white/10 hover:bg-black/80'
                    }`}
                    title="Linh hoạt: Yaw 30°, Pitch 25°, Window 6s, Kích hoạt ≥5s"
                  >
                    Linh hoạt (30°)
                  </button>
                </div>
              </div>
            </div>
            <p className="text-[10px] text-slate-400 leading-snug">
              💡 Ước lượng hướng đầu (Head Pose) làm ngưỡng tham khảo camera-facing, không coi là eye-tracking chuyên dụng.
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN (5 COLS): BƯỚC 01 KỊCH BẢN + BƯỚC 03 CHẾ ĐỘ + START CTA */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-3">
          {/* BƯỚC 01: CHỌN VỊ TRÍ PHỎNG VẤN */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="rounded-2xl border p-4 space-y-3 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span
                style={{ color: 'var(--studio-text-secondary)' }}
                className="text-[11px] font-bold uppercase tracking-wider font-['JetBrains_Mono',monospace]"
              >
                BƯỚC 01 · CHỌN VỊ TRÍ PHỎNG VẤN
              </span>
              <span
                style={{ color: 'var(--studio-accent)' }}
                className="text-[11px] font-['JetBrains_Mono',monospace] font-semibold"
              >
                {questions.length > 0 ? `${questions.length} CÂU HỎI` : ''}
              </span>
            </div>

            <div className="space-y-2.5">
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
                    className={cn(
                      'w-full text-left p-3.5 rounded-xl transition-all border flex items-center justify-between gap-3 group shadow-sm',
                      isSelected && 'ring-1 ring-[var(--studio-accent)]'
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        style={{
                          backgroundColor: isSelected ? 'var(--studio-accent)' : 'var(--studio-surface)',
                          color: isSelected ? '#fff' : 'var(--studio-text-secondary)',
                        }}
                        className="p-2 rounded-xl transition-colors shrink-0"
                      >
                        {sc.id.includes('ai') ? <Bot size={18} /> : <Sparkles size={18} />}
                      </div>
                      <div className="min-w-0">
                        <h3
                          style={{ color: 'var(--studio-text)' }}
                          className="text-sm font-bold leading-snug"
                        >
                          {sc.title}
                        </h3>
                        <span
                          style={{ color: 'var(--studio-text-secondary)' }}
                          className="text-[11px] block truncate"
                        >
                          {sc.target_role}
                        </span>
                      </div>
                    </div>

                    {isSelected && (
                      <div
                        style={{ backgroundColor: 'var(--studio-accent)' }}
                        className="h-5 w-5 rounded-full flex items-center justify-center text-white shrink-0"
                      >
                        <Check size={12} strokeWidth={3} />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* BƯỚC 03: CHẾ ĐỘ PHẢN HỒI */}
          <div
            style={{
              backgroundColor: 'var(--studio-surface)',
              borderColor: 'var(--studio-border)',
            }}
            className="rounded-2xl border p-4 space-y-2.5 transition-colors"
          >
            <span
              style={{ color: 'var(--studio-text-secondary)' }}
              className="text-[11px] font-bold uppercase tracking-wider font-['JetBrains_Mono',monospace] block"
            >
              BƯỚC 03 · CHẾ ĐỘ PHẢN HỒI
            </span>

            <div
              style={{
                backgroundColor: 'var(--studio-surface-subtle)',
                borderColor: 'var(--studio-border)',
              }}
              className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border"
            >
              <button
                type="button"
                onClick={() => onModeChange('B')}
                style={{
                  backgroundColor: selectedMode === 'B' ? 'var(--studio-accent)' : 'transparent',
                  color: selectedMode === 'B' ? '#fff' : 'var(--studio-text-secondary)',
                }}
                className="py-2.5 px-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Zap size={14} className={selectedMode === 'B' ? 'text-amber-300' : ''} />
                <span>Cảnh báo (Mode B)</span>
              </button>

              <button
                type="button"
                onClick={() => onModeChange('A')}
                style={{
                  backgroundColor: selectedMode === 'A' ? 'var(--studio-accent)' : 'transparent',
                  color: selectedMode === 'A' ? '#fff' : 'var(--studio-text-secondary)',
                }}
                className="py-2.5 px-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Shield size={14} />
                <span>Yên tĩnh (Mode A)</span>
              </button>
            </div>

            <p style={{ color: 'var(--studio-text-secondary)' }} className="text-[11px] leading-relaxed">
              {selectedMode === 'B'
                ? 'Hiển thị nhắc nhở tinh tế có giới hạn tần suất (cooldown) khi nói quá nhanh, nhiều từ đệm hoặc lệch hướng đầu.'
                : 'Tắt hoàn toàn mọi chỉ số WPM, hiệu ứng viền và cảnh báo trong lúc nói; chỉ tổng hợp báo cáo sau buổi.'}
            </p>
          </div>

          {/* NÚT BẮT ĐẦU CHUẨN FITTS'S LAW */}
          <div>
            <Button
              variant="default"
              size="lg"
              onClick={onStart}
              disabled={!canStart || !streamReady}
              style={{ backgroundColor: 'var(--studio-accent)' }}
              className="w-full h-14 text-sm font-extrabold hover:opacity-95 active:scale-[0.99] text-white rounded-2xl shadow-xl flex items-center justify-center gap-3 transition-all"
            >
              <span>VÀO PHÒNG PHỎNG VẤN NGAY</span>
              <ArrowRight size={19} />
            </Button>

            {startError && (
              <p className="text-xs text-rose-400 text-center mt-2 font-medium">{startError}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
