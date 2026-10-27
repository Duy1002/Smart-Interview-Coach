import React from 'react';
import { ArrowRight, AudioLines, BarChart3, Eye } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface WelcomeLandingProps {
  onContinue: () => void;
  hasReport: boolean;
  onViewReport: () => void;
}

const features = [
  { icon: AudioLines, title: 'Phân tích giọng nói', detail: 'Theo dõi tốc độ nói và từ đệm theo thời gian thực.' },
  { icon: Eye, title: 'Theo dõi hướng mặt', detail: 'Nhận phản hồi về mức độ hướng về camera.' },
  { icon: BarChart3, title: 'Báo cáo sau phiên', detail: 'Xem transcript, chỉ số và gợi ý từ phiên vừa luyện.' },
];

export const WelcomeLanding: React.FC<WelcomeLandingProps> = ({ onContinue, hasReport, onViewReport }) => {
  const reduceMotion = useReducedMotion();
  const entrance = {
    hidden: { opacity: 0, y: reduceMotion ? 0 : 14 },
    visible: { opacity: 1, y: 0, transition: { duration: reduceMotion ? 0 : 0.38, staggerChildren: reduceMotion ? 0 : 0.08, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
  };
  const item = {
    hidden: { opacity: 0, y: reduceMotion ? 0 : 10 },
    visible: { opacity: 1, y: 0, transition: { duration: reduceMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
  };

  return (
    <section className="welcome-page welcome-editorial" aria-labelledby="welcome-title">
      <div className="welcome-copy">
        <motion.div className="welcome-title-wrap" variants={item} initial="hidden" animate="visible">
          <h1 id="welcome-title" className="welcome-title">
            <span className="welcome-title-line">SMART</span>
            <span className="welcome-title-line">INTERVIEW</span>
            <span className="welcome-title-line">COACH</span>
          </h1>
        </motion.div>

        <motion.div className="welcome-actions" variants={item} initial="hidden" animate="visible">
          <button className="primary-cta welcome-cta" type="button" onClick={onContinue}>Bắt đầu luyện tập <ArrowRight size={18} /></button>
          {hasReport && <button className="welcome-report-link" type="button" onClick={onViewReport}>Xem báo cáo gần nhất</button>}
        </motion.div>
      </div>

      <motion.div className="welcome-features" variants={entrance} initial="hidden" animate="visible">
        {features.map(({ icon: Icon, title, detail }) => (
          <motion.article className="welcome-feature" key={title} variants={item}>
            <span className="welcome-feature-icon"><Icon size={19} /></span>
            <span><strong>{title}</strong><small>{detail}</small></span>
          </motion.article>
        ))}
      </motion.div>

      <motion.button
        type="button"
        className="welcome-next-arrow screen-nav-arrow screen-nav-arrow--right"
        onClick={onContinue}
        aria-label="Đi đến trang chuẩn bị buổi luyện tập"
        title="Đi đến trang chuẩn bị buổi luyện tập"
        whileHover={reduceMotion ? undefined : { x: 4, scale: 1.03 }}
        whileTap={reduceMotion ? undefined : { scale: 0.97 }}
        transition={{ duration: 0.18 }}
      >
        <ArrowRight size={23} />
      </motion.button>
    </section>
  );
};
