import { useEffect, useRef } from 'react';

const COLORS = ['#d92d32', '#1f63d6', '#1b8243', '#ffc61a', '#17140f'];
const BURST_GAP_MS = 650;

interface Piece {
    x: number; y: number; vx: number; vy: number;
    size: number; color: string; angle: number; spin: number;
}

// Party poppers going off from both bottom corners. Render it inside the open
// dialog: anything outside would sit behind the dialog's backdrop.
export default function Confetti({ bursts }: { bursts: number }) {
    const ref = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = ref.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const width = window.innerWidth;
        const height = window.innerHeight;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = width * ratio;
        canvas.height = height * ratio;
        ctx.scale(ratio, ratio);

        let pieces: Piece[] = [];
        let fired = 0;
        let frame = 0;
        let start = 0;
        let last = 0;

        const pop = () => {
            const count = width < 600 ? 45 : 80;
            for (const side of [0, 1]) {
                for (let i = 0; i < count; i++) {
                    // Aim up and inwards, fast enough to reach the top of the screen.
                    const angle = (50 + Math.random() * 35) * (Math.PI / 180);
                    const speed = Math.sqrt(2 * 900 * height) * (0.45 + Math.random() * 0.6);
                    pieces.push({
                        x: side * width,
                        y: height,
                        vx: Math.cos(angle) * speed * (side ? -1 : 1) * Math.min(1, width / 900 + 0.35),
                        vy: -Math.sin(angle) * speed,
                        size: 6 + Math.random() * 7,
                        color: COLORS[Math.floor(Math.random() * COLORS.length)],
                        angle: Math.random() * Math.PI,
                        spin: (Math.random() - 0.5) * 14,
                    });
                }
            }
        };

        const draw = (now: number) => {
            if (!start) start = last = now;
            const dt = Math.min(0.04, (now - last) / 1000);
            last = now;
            while (fired < bursts && now - start >= fired * BURST_GAP_MS) { pop(); fired++; }

            ctx.clearRect(0, 0, width, height);
            pieces = pieces.filter(p => p.y < height + 20);
            for (const p of pieces) {
                p.vx *= 1 - 0.7 * dt;
                p.vy = Math.min(p.vy + 900 * dt, 260); // paper flutters down slowly
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.angle += p.spin * dt;
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.angle);
                ctx.scale(1, Math.cos(p.angle * 1.7));
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
                ctx.restore();
            }
            if (pieces.length > 0 || fired < bursts) frame = requestAnimationFrame(draw);
        };
        frame = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(frame);
    }, [bursts]);

    return <canvas ref={ref} aria-hidden="true" data-confetti className="fixed inset-0 size-full pointer-events-none" />;
}
