import React from 'react';
interface AudioVisualizerProps { level: number; isRecording: boolean; }
export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ level, isRecording }) => (
  <div className="audio-bars" role="img" aria-label={isRecording ? `Mức âm thanh ${level} phần trăm` : 'Microphone tạm dừng'}>
    {Array.from({ length: 14 }, (_, index) => {
      const envelope = 0.22 + Math.abs(Math.sin((index + 1) * 1.31)) * 0.78;
      const height = isRecording ? Math.max(3, Math.min(21, level * envelope * 0.2)) : 3;
      return <i key={index} style={{ height: `${height}px`, opacity: isRecording && level > 4 ? 0.9 : 0.35 }} />;
    })}
  </div>
);
