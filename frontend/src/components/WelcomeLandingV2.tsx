import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from './ui/button';

interface WelcomeLandingV2Props {
  onContinue: () => void;
  hasReport: boolean;
  onViewReport: () => void;
}

const highlights = [
  {
    step: '01',
    title: 'Nhịp độ nói & từ đệm',
    detail: 'Đo tốc độ nói (WPM) trên từng lượt trả lời và đánh dấu các từ ngập ngừng.',
  },
  {
    step: '02',
    title: 'Hướng mặt trước camera',
    detail: 'Ước lượng góc quay đầu trực tiếp trên trình duyệt để duy trì tư thế nhìn về phía người nghe.',
  },
  {
    step: '03',
    title: 'Câu hỏi đào sâu',
    detail: 'Đọc câu hỏi bằng giọng nói và gợi ý câu hỏi nối tiếp dựa trên nội dung bạn vừa trình bày.',
  },
];

export const WelcomeLandingV2: React.FC<WelcomeLandingV2Props> = ({
  onContinue,
  hasReport,
  onViewReport,
}) => {
  return (
    <section className="min-h-[calc(100vh-108px)] px-6 py-8 flex flex-col justify-center select-none">
      <div className="max-w-4xl mx-auto w-full space-y-12">
        {/* Minimalist Hero */}
        <div className="space-y-4 max-w-2xl">
          <p
            style={{ color: 'var(--studio-text-muted)' }}
            className="text-xs font-medium tracking-wide"
          >
            Luyện tập phỏng vấn 1–1 · Độ lưu loát & Phong thái
          </p>

          <h1
            style={{ color: 'var(--studio-text)' }}
            className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight"
          >
            Thực hành trả lời phỏng vấn trước camera
          </h1>

          <p
            style={{ color: 'var(--studio-text-secondary)' }}
            className="text-sm sm:text-base leading-relaxed"
          >
            Tập trung rèn độ lưu loát (tốc độ nói, từ đệm), phong thái trước camera (hướng nhìn) và phản xạ trả lời câu hỏi nối tiếp.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              variant="default"
              size="lg"
              onClick={onContinue}
              style={{ backgroundColor: 'var(--studio-accent)' }}
              className="h-11 px-6 text-sm font-semibold text-white rounded-lg flex items-center gap-2 hover:opacity-95 transition-opacity"
            >
              <span>Thiết lập buổi tập</span>
              <ArrowRight size={16} />
            </Button>

            {hasReport && (
              <Button
                variant="outline"
                size="lg"
                onClick={onViewReport}
                style={{
                  backgroundColor: 'var(--studio-surface)',
                  borderColor: 'var(--studio-border-strong)',
                  color: 'var(--studio-text)',
                }}
                className="h-11 px-5 text-sm font-medium rounded-lg hover:bg-[var(--studio-surface-hover)]"
              >
                <span>Xem báo cáo gần nhất</span>
              </Button>
            )}
          </div>
        </div>

        {/* Clean 3-column specification strip (No AI card bloat) */}
        <div
          style={{ borderColor: 'var(--studio-border)' }}
          className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8 border-t"
        >
          {highlights.map((item) => (
            <div key={item.step} className="space-y-1.5">
              <span
                style={{ color: 'var(--studio-text-muted)' }}
                className="text-xs font-['JetBrains_Mono',monospace] tabular-nums"
              >
                {item.step}
              </span>
              <h2
                style={{ color: 'var(--studio-text)' }}
                className="text-sm font-semibold"
              >
                {item.title}
              </h2>
              <p
                style={{ color: 'var(--studio-text-secondary)' }}
                className="text-xs leading-relaxed"
              >
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
