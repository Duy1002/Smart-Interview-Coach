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
    detail: 'Mô hình STT Gipformer 1.5 tính toán WPM và nhận diện từ đệm (ừm, à) theo thời gian thực.',
    tag: 'Audio AI',
  },
  {
    icon: Compass,
    title: 'Theo dõi Hướng nhìn & Tư thế',
    detail: 'Phân tích góc quay đầu (Yaw/Pitch) qua MediaPipe Mesh để duy trì phong thái tự tin trước camera.',
    tag: 'Vision AI',
  },
  {
    icon: Bot,
    title: 'Hỏi tiếp nối thông minh',
    detail: 'Mô hình GPT-OSS-20B đào sâu câu trả lời theo phương pháp phỏng vấn chuyên gia kỹ thuật.',
    tag: 'LLM Coach',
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
    <section className="min-h-[calc(100vh-120px)] px-6 py-12 flex flex-col justify-center select-none transition-colors">
      <div className="max-w-6xl mx-auto w-full space-y-12">
        {/* HERO SECTION */}
        <div className="space-y-6 max-w-3xl">
          <div
            style={{
              backgroundColor: 'var(--studio-badge-bg)',
              color: 'var(--studio-badge-text)',
              borderColor: 'var(--studio-badge-border)',
            }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-semibold font-['JetBrains_Mono',monospace]"
          >
            <Sparkles size={13} style={{ color: 'var(--studio-accent)' }} />
            <span>NỀN TẢNG LUYỆN PHỎNG VẤN TRÍ TUỆ NHÂN TẠO CHUẨN HCI</span>
          </div>

          <h1
            style={{ color: 'var(--studio-text)' }}
            className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.15]"
          >
            Nâng tầm phong thái phỏng vấn cùng <span style={{ color: 'var(--studio-accent)' }}>AI Studio Coach</span>
          </h1>

          <p
            style={{ color: 'var(--studio-text-secondary)' }}
            className="text-base sm:text-lg leading-relaxed max-w-2xl"
          >
            Luyện tập phỏng vấn thực tế với phản hồi thời gian thực về nhịp độ nói, ánh mắt giao tiếp và câu hỏi đào sâu từ mô hình ngôn ngữ lớn chuyên sâu.
          </p>

          {/* ACTION BUTTONS */}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Button
              variant="default"
              size="lg"
              onClick={onContinue}
              style={{ backgroundColor: 'var(--studio-accent)' }}
              className="h-13 px-8 text-sm font-bold text-white rounded-xl flex items-center gap-2.5 active:scale-95 transition-all shadow-xl hover:opacity-90"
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
                className="h-13 px-6 text-sm font-semibold rounded-xl hover:bg-[var(--studio-surface-subtle)]"
              >
                <span>Xem báo cáo gần nhất</span>
              </Button>
            )}
          </div>
        </div>

        {/* 3 CORE PILLARS (TONAL SHIFT - ZERO NESTED CARDS) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
          {features.map((f, i) => (
            <div
              key={i}
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
              }}
              className="p-6 rounded-2xl border flex flex-col justify-between space-y-4 transition-all hover:border-[var(--studio-border-strong)] shadow-sm group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div
                    style={{
                      backgroundColor: 'var(--studio-surface-subtle)',
                      color: 'var(--studio-accent)',
                    }}
                    className="p-3 rounded-xl transition-colors group-hover:scale-105"
                  >
                    <f.icon size={22} />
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
                  className="text-base font-bold"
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

              <div
                style={{ color: 'var(--studio-accent)' }}
                className="text-xs font-semibold flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity"
              >
                <span>Khám phá công nghệ</span>
                <ArrowRight size={13} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
