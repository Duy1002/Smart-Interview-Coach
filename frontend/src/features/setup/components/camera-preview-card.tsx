import React from 'react';
import { Camera, UserCheck } from 'lucide-react';
import { Button } from '../../../components/ui/button';

interface CameraPreviewCardProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  streamReady: boolean;
  cameraError: string | null;
  faceDetected: boolean;
  neutralCalibrated: boolean;
  calibrateNeutral: () => void;
}

export const CameraPreviewCard: React.FC<CameraPreviewCardProps> = ({
  videoRef,
  streamReady,
  cameraError,
  faceDetected,
  neutralCalibrated,
  calibrateNeutral,
}) => {
  return (
    <div className="bg-[#0B0F19] rounded-2xl p-6 border border-slate-800/60 space-y-4">
      <div>
        <span className="text-[11px] font-bold text-blue-400 uppercase tracking-wider block font-['JetBrains_Mono',monospace]">
          Bước 03
        </span>
        <h2 className="text-lg font-semibold text-white">Kiểm tra tư thế</h2>
      </div>

      <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800/80 aspect-video">
        <video
          ref={videoRef}
          muted
          playsInline
          className="w-full h-full object-cover transform -scale-x-100"
        />

        {!streamReady && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-500 bg-slate-950">
            <Camera size={28} className="animate-pulse" />
            <span className="text-xs">{cameraError || 'Đang mở webcam...'}</span>
          </div>
        )}

        {streamReady && (
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none">
            <span className="text-[11px] px-2.5 py-1 rounded bg-slate-950/80 backdrop-blur-md text-slate-300 font-['JetBrains_Mono',monospace]">
              {faceDetected ? '✓ Đã nhận diện mặt' : 'Đưa mặt vào tâm'}
            </span>

            {faceDetected && (
              <Button
                variant="default"
                size="sm"
                onClick={calibrateNeutral}
                icon={<UserCheck size={12} />}
                className="h-7 text-[11px] px-2.5 py-0.5 bg-blue-600 hover:bg-blue-500 text-white font-medium shadow pointer-events-auto"
              >
                {neutralCalibrated ? 'Đã hiệu chuẩn' : 'Hiệu chuẩn tâm'}
              </Button>
            )}
          </div>
        )}
      </div>

      <p className="text-xs text-slate-400 leading-relaxed">
        Ngồi thẳng lưng, mắt nhìn hướng chính diện vào màn hình. Bấm nút <strong>Hiệu chuẩn tâm</strong> để hệ thống ghi nhớ tư thế ngồi chuẩn của bạn.
      </p>
    </div>
  );
};

