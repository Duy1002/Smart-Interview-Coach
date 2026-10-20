import React from 'react';

interface AudioVisualizerProps {
  level: number; // 0 to 100
  isRecording: boolean;
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ level, isRecording }) => {
  const bars = 16;

  return (
    <div className="flex items-center gap-1 h-8 px-3 rounded-lg bg-slate-900/60 border border-slate-800">
      {Array.from({ length: bars }).map((_, i) => {
        // Compute pseudo bar height based on overall audio level
        const offset = Math.sin((i / bars) * Math.PI);
        const dynamicHeight = isRecording
          ? Math.max(4, Math.min(28, (level * 0.28 * offset) + (Math.random() * (level > 5 ? 4 : 1))))
          : 4;

        return (
          <div
            key={i}
            className={`w-1 rounded-full transition-all duration-75 ${
              isRecording
                ? level > 10
                  ? 'bg-gradient-to-t from-indigo-500 to-cyan-400'
                  : 'bg-slate-700'
                : 'bg-slate-800'
            }`}
            style={{ height: `${dynamicHeight}px` }}
          />
        );
      })}
    </div>
  );
};
