import React, { useEffect, useRef } from 'react';
import backgroundVideo from '../../background.mp4';

type BackgroundVariant = 'lobby' | 'session' | 'report';

interface AnimatedParticleBackgroundProps {
  variant: BackgroundVariant;
}

interface Particle {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  phase: number;
  speed: number;
  drift: number;
  hue: number;
}

const intensityByVariant: Record<BackgroundVariant, number> = {
  lobby: 1,
  session: 0.3,
  report: 0.48,
};

export const AnimatedParticleBackground: React.FC<AnimatedParticleBackgroundProps> = ({ variant }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotionPreference = () => {
      video.playbackRate = 1.0;
      if (reducedMotion.matches) video.pause();
      else if (video.paused) void video.play().catch(() => undefined);
    };
    syncMotionPreference();
    video.addEventListener('loadedmetadata', syncMotionPreference);
    reducedMotion.addEventListener('change', syncMotionPreference);
    return () => {
      video.removeEventListener('loadedmetadata', syncMotionPreference);
      reducedMotion.removeEventListener('change', syncMotionPreference);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !context) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const intensity = intensityByVariant[variant];
    let width = 0;
    let height = 0;
    let pixelRatio = 1;
    let frameId = 0;
    let particles: Particle[] = [];

    const createParticles = () => {
      const areaCount = Math.floor((width * height) / 10500);
      const count = Math.max(48, Math.min(190, areaCount)) * intensity;
      particles = Array.from({ length: Math.round(count) }, () => {
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.pow(Math.random(), 1.55);
        return {
          x: width * 0.5 + Math.cos(angle) * width * 0.48 * radius,
          y: height * 0.37 + Math.sin(angle) * height * 0.38 * radius,
          radius: 0.35 + Math.random() * (intensity > 0.7 ? 1.35 : 0.9),
          alpha: 0.18 + Math.random() * 0.58,
          phase: Math.random() * Math.PI * 2,
          speed: 0.00012 + Math.random() * 0.00028,
          drift: 0.12 + Math.random() * 0.45,
          hue: [195, 207, 218, 229, 246][Math.floor(Math.random() * 5)],
        };
      });
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      createParticles();
      draw(0);
    };

    const draw = (time: number) => {
      context.clearRect(0, 0, width, height);

      const glow = context.createRadialGradient(width * 0.5, height * 0.32, 0, width * 0.5, height * 0.32, Math.max(width, height) * 0.58);
      glow.addColorStop(0, `rgba(18, 107, 255, ${0.16 * intensity})`);
      glow.addColorStop(0.38, `rgba(35, 205, 255, ${0.055 * intensity})`);
      glow.addColorStop(1, 'rgba(3, 7, 18, 0)');
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);

      particles.forEach((particle, index) => {
        const driftX = Math.sin(time * particle.speed + particle.phase) * particle.drift;
        const driftY = Math.cos(time * particle.speed * 0.8 + particle.phase) * particle.drift * 0.7;
        const twinkle = 0.72 + Math.sin(time * 0.001 + particle.phase) * 0.28;
        const x = particle.x + driftX;
        const y = particle.y + driftY;
        context.beginPath();
        context.arc(x, y, particle.radius, 0, Math.PI * 2);
        context.fillStyle = `hsla(${particle.hue}, 100%, ${particle.hue > 235 ? 75 : 67}%, ${particle.alpha * intensity * twinkle})`;
        context.fill();
        if (index % 9 === 0 && intensity > 0.4) {
          context.beginPath();
          context.arc(x, y, particle.radius * 3.2, 0, Math.PI * 2);
          context.fillStyle = `hsla(${particle.hue}, 100%, 65%, ${particle.alpha * 0.045 * intensity})`;
          context.fill();
        }
      });

      const rippleY = height * 0.91;
      const rippleGradient = context.createLinearGradient(width * 0.12, rippleY, width * 0.88, rippleY);
      rippleGradient.addColorStop(0, `rgba(18, 107, 255, 0)`);
      rippleGradient.addColorStop(0.32, `rgba(18, 107, 255, ${0.22 * intensity})`);
      rippleGradient.addColorStop(0.52, `rgba(53, 207, 255, ${0.34 * intensity})`);
      rippleGradient.addColorStop(0.72, `rgba(18, 107, 255, ${0.2 * intensity})`);
      rippleGradient.addColorStop(1, 'rgba(18, 107, 255, 0)');
      context.lineWidth = 1;
      context.strokeStyle = rippleGradient;
      for (let ring = 0; ring < 8; ring += 1) {
        const wobble = reducedMotion.matches ? 0 : Math.sin(time * 0.00022 + ring * 0.65) * 4;
        context.beginPath();
        context.ellipse(width * 0.5, rippleY, width * (0.12 + ring * 0.078) + wobble, height * (0.018 + ring * 0.012), 0, Math.PI, Math.PI * 2);
        context.globalAlpha = 0.38 + (ring % 3) * 0.12;
        context.stroke();
      }
      context.globalAlpha = 1;
    };

    const animate = (time: number) => {
      draw(time);
      if (!reducedMotion.matches && !document.hidden) frameId = window.requestAnimationFrame(animate);
    };
    const startAnimation = () => {
      window.cancelAnimationFrame(frameId);
      if (reducedMotion.matches || document.hidden) draw(0);
      else frameId = window.requestAnimationFrame(animate);
    };
    const onVisibilityChange = () => startAnimation();

    resize();
    startAnimation();
    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    reducedMotion.addEventListener('change', startAnimation);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotion.removeEventListener('change', startAnimation);
      context.clearRect(0, 0, width, height);
    };
  }, [variant]);

  return (
    <div className={`animated-particle-background intensity-${variant}`} aria-hidden="true">
      <video ref={videoRef} className="animated-background-video" src={backgroundVideo} autoPlay loop muted playsInline preload="auto" tabIndex={-1} />
      <canvas ref={canvasRef} />
    </div>
  );
};
