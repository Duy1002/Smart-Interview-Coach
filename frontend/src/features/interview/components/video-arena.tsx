import React from 'react';
import { Camera, Check, Compass, Gauge, Mic, UserCheck } from 'lucide-react';
import { AudioVisualizer } from '../../../components/AudioVisualizer';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';

interface VideoArenaProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  cameraError: boolean;
  audioLevel: number;
  isConnected: boolean;
  faceDetected: boolean;
  landmarksReliable?: boolean;
  trackingStatusMessage?: string | null;
  isEyeDeviated: boolean;
  deviationSeconds: number;
  visionReady: boolean;
  neutralCalibrated: boolean;
  calibrateNeutral: () => void;
  latestWpm: number | null;
}

export const VideoArena: React.FC<VideoArenaProps> = ({
  videoRef,
  cameraError,
  audioLevel,
  isConnected,
  faceDetected,
  landmarksReliable = faceDetected,
  trackingStatusMessage,
  isEyeDeviated,
  deviationSeconds,
  visionReady,
  neutralCalibrated,
  calibrateNeutral,
  latestWpm,
}) => {
  return (
    <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800/80 shadow-2xl aspect-video group">
      <video
        ref={videoRef}
        muted
        playsInline
        className="w-full h-full object-cover transform -scale-x-100"
      />

      {/* Camera Fallback / Error */}
      {cameraError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/90 text-slate-400">
          <Camera size={32} />
          <span className="text-sm">Không thể truy cập camera. Vui lòng kiểm tra quyền trình duyệt.</span>
        </div>
      )}

      {/* Over-video HUD: Micro Level */}
      <div className="absolute top-4 left-4 flex items-center gap-2 bg-slate-950/70 backdrop-blur-md px-3 py-1.5 rounded-full border border-slate-800/80 text-xs font-medium text-slate-300">
        <Mic size={13} className={audioLevel > 15 ? 'text-emerald-400' : 'text-slate-400'} />
        <AudioVisualizer level={audioLevel} isRecording={isConnected} />
      </div>

      {/* Over-video HUD: Head Pose & Eye Direction */}
      <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <div
            className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md backdrop-blur-md font-['JetBrains_Mono',monospace] transition-all ${!landmarksReliable
              ? 'bg-amber-950/80 text-amber-300 border border-amber-800/60'
              : isEyeDeviated
                ? 'bg-rose-950/80 text-rose-300 border border-rose-800/60'
                : 'bg-slate-950/70 text-slate-300 border border-slate-800/60'
              }`}
          >
            <Compass size={13} />
            <span>
              {!landmarksReliable
                ? (trackingStatusMessage || 'Tạm thời không đo được')
                : isEyeDeviated
                  ? `Lệch hướng đầu (${deviationSeconds.toFixed(1)}s/5.0s)`
                  : 'Hướng mặt chính diện'}
            </span>
          </div>

          {visionReady && faceDetected && (
            <Button
              variant="outline"
              size="sm"
              onClick={calibrateNeutral}
              className="h-7 text-[11px] px-2 py-0.5 bg-slate-900/80 hover:bg-slate-800 text-slate-300 border-slate-700/80 pointer-events-auto"
              title="Hiệu chuẩn lại vị trí ngồi thẳng của bạn"
            >
              <Check size={11} className="mr-1" />
              {neutralCalibrated ? 'Đã hiệu chuẩn' : 'Đặt lại tâm'}
            </Button>
          )}
        </div>

        {/* Speech Pace HUD */}
        <div className="flex items-center gap-1.5 text-xs font-['JetBrains_Mono',monospace] bg-slate-950/70 backdrop-blur-md px-3 py-1 rounded-md border border-slate-800/60 text-slate-300">
          <Gauge size={13} className="text-emerald-400" />
          <span>{latestWpm !== null ? `${latestWpm} WPM` : '— WPM'}</span>
        </div>
      </div>
    </div>
  );
};

