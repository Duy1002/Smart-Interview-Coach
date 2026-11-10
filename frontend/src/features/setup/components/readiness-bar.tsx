import React from 'react';
import { Camera, Video, Mic, Wifi } from 'lucide-react';
import { ConnectionStatus } from '../../../hooks/useInterviewSession';

interface ReadinessBarProps {
  streamReady: boolean;
  cameraError: string | null;
  isMediaPipeReady: boolean;
  faceDetected: boolean;
  visionError: string | null;
  microphonePermission: 'checking' | 'granted' | 'prompt' | 'denied' | 'unknown';
  connectionStatus: ConnectionStatus;
}

export const ReadinessBar: React.FC<ReadinessBarProps> = ({
  streamReady,
  isMediaPipeReady,
  faceDetected,
  microphonePermission,
  connectionStatus,
}) => {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-[#0B0F19] p-3 rounded-2xl border border-slate-800/60">
      {/* 1. Camera */}
      <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-900/50">
        <div
          className={`p-2 rounded-lg ${
            streamReady ? 'bg-emerald-950/80 text-emerald-400' : 'bg-rose-950/80 text-rose-400'
          }`}
        >
          <Camera size={16} />
        </div>
        <div className="text-xs min-w-0">
          <span className="text-slate-400 block font-medium">Webcam</span>
          <span className="text-slate-200 font-semibold truncate block">
            {streamReady ? 'Đã kết nối' : 'Cần quyền'}
          </span>
        </div>
      </div>

      {/* 2. Face Mesh */}
      <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-900/50">
        <div
          className={`p-2 rounded-lg ${
            isMediaPipeReady && faceDetected
              ? 'bg-emerald-950/80 text-emerald-400'
              : 'bg-amber-950/80 text-amber-400'
          }`}
        >
          <Video size={16} />
        </div>
        <div className="text-xs min-w-0">
          <span className="text-slate-400 block font-medium">Theo dõi mặt</span>
          <span className="text-slate-200 font-semibold truncate block">
            {!isMediaPipeReady ? 'Đang tải' : faceDetected ? 'Nhận diện tốt' : 'Chưa thấy mặt'}
          </span>
        </div>
      </div>

      {/* 3. Micro */}
      <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-900/50">
        <div
          className={`p-2 rounded-lg ${
            microphonePermission === 'granted'
              ? 'bg-emerald-950/80 text-emerald-400'
              : 'bg-slate-800 text-slate-400'
          }`}
        >
          <Mic size={16} />
        </div>
        <div className="text-xs min-w-0">
          <span className="text-slate-400 block font-medium">Microphone</span>
          <span className="text-slate-200 font-semibold truncate block">
            {microphonePermission === 'granted' ? 'Sẵn sàng' : 'Hỏi khi bắt đầu'}
          </span>
        </div>
      </div>

      {/* 4. WebSocket & API */}
      <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-900/50">
        <div
          className={`p-2 rounded-lg ${
            connectionStatus === 'connected'
              ? 'bg-emerald-950/80 text-emerald-400'
              : 'bg-rose-950/80 text-rose-400'
          }`}
        >
          <Wifi size={16} />
        </div>
        <div className="text-xs min-w-0">
          <span className="text-slate-400 block font-medium">Máy chủ AI</span>
          <span className="text-slate-200 font-semibold truncate block">
            {connectionStatus === 'connected' ? 'Kết nối ổn định' : 'Đang kết nối...'}
          </span>
        </div>
      </div>
    </div>
  );
};

