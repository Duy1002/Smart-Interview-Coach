import React from 'react';
import { ArrowRight, AudioLines, Award, BarChart3, Bot, Compass, Eye, Shield, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { useStudioTheme } from '../context/ThemeContext';
import { cn } from '../utils/cn';

interface WelcomeLandingV2Props {
  onContinue: () => void;
  hasReport: boolean;
  onViewReport: () => void;
}

const features = [
  {
    icon: AudioLines,
    title: 'Phân tích Giọng nói & Nhịp độ',
    detail: 'Nhận dạng giọng nói tiếng Việt theo thời gian thực để đo tốc độ (WPM) và phát hiện từ đệm (ừm, à).',
    tag: 'Audio AI',
  },
  {
    icon: Compass,
    title: 'Ước lượng Hướng mặt & Tư thế',
    detail: 'Ước lượng góc quay đầu (Yaw/Pitch) cục bộ trên trình duyệt để hỗ trợ duy trì tư thế tự tin trước camera.',
    tag: 'Vision AI',
  },
  {
    icon: Bot,
    title: 'Hỏi đào sâu thông minh',
    detail: 'Trợ lý AI gợi ý câu hỏi nối tiếp bám sát câu trả lời thực tế của bạn theo kịch bản chuyên môn.',
    tag: 'AI Coach',
  },
];

export const WelcomeLandingV2: React.FC<WelcomeLandingV2Props> = ({
  onContinue,
  hasReport,
  onViewReport,
}) => {
  const { theme } = useStudioTheme();
  const reduceMotion = useReducedMotion();

  return (
    <section className="min-h-[calc(100vh-110px)] px-6 py-6 flex flex-col justify-center select-none transition-colors">
      <div className="max-w-6xl mx-auto w-full space-y-7">
        {/* HERO SECTION */}
        <div className="space-y-4 max-w-3xl">
          <div
            style={{
              backgroundColor: 'var(--studio-badge-bg)',
              color: 'var(--studio-badge-text)',
              borderColor: 'var(--studio-badge-border)',
            }}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold font-['JetBrains_Mono',monospace]"
          >
            <Sparkles size={13} style={{ color: 'var(--studio-accent)' }} />
            <span>NỀN TẢNG LUYỆN PHỎNG VẤN TRÍ TUỆ NHÂN TẠO CHUẨN HCI</span>
          </div>

          <h1
            style={{ color: 'var(--studio-text)' }}
            className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.15]"
          >
            Nâng tầm phong thái phỏng vấn cùng <span style={{ color: 'var(--studio-accent)' }}>AI Studio Coach</span>
          </h1>

          <p
            style={{ color: 'var(--studio-text-secondary)' }}
            className="text-sm sm:text-base leading-relaxed max-w-2xl"
          >
            Luyện tập phỏng vấn thực tế với phản hồi về nhịp độ nói, hướng mặt trước camera và câu hỏi đào sâu từ trợ lý AI.
          </p>

          {/* ACTION BUTTONS */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              variant="default"
              size="lg"
              onClick={onContinue}
              style={{ backgroundColor: 'var(--studio-accent)' }}
              className="h-12 px-7 text-sm font-bold text-white rounded-xl flex items-center gap-2.5 active:scale-95 transition-all shadow-xl hover:opacity-90"
            >
              <span>Bắt đầu buổi luyện tập</span>
              <ArrowRight size={17} />
            </Button>

            {hasReport && (
              <Button
                variant="outline"
                size="lg"
                onClick={onViewReport}
                style={{
                  backgroundColor: 'var(--studio-surface)',
                  borderColor: 'var(--studio-border)',
                  color: 'var(--studio-text)',
                }}
                className="h-12 px-6 text-sm font-semibold rounded-xl hover:bg-[var(--studio-surface-subtle)]"
              >
                <span>Xem báo cáo gần nhất</span>
              </Button>
            )}
          </div>
        </div>

        {/* 3 CORE PILLARS (COMPACT, NO FAKE INTERACTIVE LINKS) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {features.map((f, i) => (
            <div
              key={i}
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
              className="p-4 rounded-2xl border flex flex-col justify-between space-y-2.5 transition-all hover:border-[var(--studio-border-strong)] shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div
                  style={{
                    backgroundColor: 'var(--studio-surface-subtle)',
                    color: 'var(--studio-accent)',
                  }}
                  className="p-2.5 rounded-xl"
                >
                  <f.icon size={20} />
                </div>
                <span
                  style={{
                    backgroundColor: 'var(--studio-badge-bg)',
                    color: 'var(--studio-badge-text)',
                    borderColor: 'var(--studio-badge-border)',
                  }}
                  className="text-[10px] font-['JetBrains_Mono',monospace] px-2 py-0.5 rounded-full border"
                >
                  {f.tag}
                </span>
              </div>
              <h3
                style={{ color: 'var(--studio-text)' }}
                className="text-sm font-bold"
              >
                {f.title}
              </h3>
              <p
                style={{ color: 'var(--studio-text-secondary)' }}
                className="text-xs leading-relaxed"
              >
                {f.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
