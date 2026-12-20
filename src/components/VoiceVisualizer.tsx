import { useEffect, useRef } from 'react';

interface VoiceVisualizerProps {
  analyser: AnalyserNode | null;
  height?: number;
  bars?: number;
}

/** مؤشر موجات صوتية هادئ: أعمدة متناظرة من المنتصف بلون التمييز */
export function VoiceVisualizer({ analyser, height = 56, bars = 36 }: VoiceVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const color = getComputedStyle(document.documentElement).getPropertyValue('--ft-accent').trim() || '#2d8ceb';
    const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    const levels = new Float32Array(bars);
    let raf = 0;

    const draw = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (analyser && data) analyser.getByteFrequencyData(data);
      const gap = 3;
      const bw = Math.max(2, (w - gap * (bars - 1)) / bars);
      const mid = (bars - 1) / 2;

      for (let i = 0; i < bars; i++) {
        // تناظر: الترددات المنخفضة في المنتصف
        const dist = Math.abs(i - mid) / mid;
        const bin = data ? Math.min(data.length - 1, Math.floor(dist * data.length * 0.7)) : 0;
        const target = data ? data[bin] / 255 : 0;
        levels[i] += (target - levels[i]) * 0.25; // تنعيم
        const bh = Math.max(2, levels[i] * (h - 4) * (1 - dist * 0.35));
        const x = i * (bw + gap);
        ctx.globalAlpha = 0.35 + levels[i] * 0.65;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(x, (h - bh) / 2, bw, bh, bw / 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [analyser, bars]);

  return <canvas ref={canvasRef} className="w-full" style={{ height }} aria-hidden="true" />;
}
