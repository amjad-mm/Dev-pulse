import { useEffect, useRef } from "react";

interface LoginCompanionBotProps {
    src?: string;
    alt?: string;
    size?: number;
    className?: string;
}

export function LoginCompanionBot({
    src = "/avatars/bot-m1-lv1.webp",
    alt = "DevPulse Companion Bot",
    size = 240,
    className = "",
}: LoginCompanionBotProps) {
    const stageRef = useRef<HTMLDivElement>(null);
    const botRef = useRef<HTMLDivElement>(null);
    const glintRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const stage = stageRef.current;
        const bot = botRef.current;
        const glint = glintRef.current;
        if (!stage || !bot) return;

        const prefersReduced =
            window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
            document.documentElement.getAttribute("data-reduce-motion") === "true";

        if (prefersReduced) {
            bot.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg)";
            return;
        }

        let targetX = 0;
        let targetY = 0;
        let currentX = 0;
        let currentY = 0;
        let rafId = 0;

        const onPointerMove = (e: PointerEvent) => {
            if (document.hidden) return;
            const rect = stage.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / Math.max(window.innerWidth * 0.45, 220)));
            const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / Math.max(window.innerHeight * 0.45, 220)));
            targetX = nx;
            targetY = ny;
        };

        const onPointerLeave = () => {
            targetX = 0;
            targetY = 0;
        };

        const tick = () => {
            if (!document.hidden) {
                currentX += (targetX - currentX) * 0.1;
                currentY += (targetY - currentY) * 0.1;

                const rotY = currentX * 16;
                const rotX = -currentY * 12;
                const shiftX = currentX * 10;
                const shiftY = currentY * 7;

                bot.style.transform = `perspective(900px) translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;

                if (glint) {
                    const gx = 50 + currentX * 26;
                    const gy = 42 + currentY * 22;
                    glint.style.background = `radial-gradient(circle at ${gx.toFixed(1)}% ${gy.toFixed(1)}%, rgba(255,255,255,0.28) 0%, rgba(56,189,248,0.16) 24%, transparent 55%)`;
                }
            }
            rafId = window.requestAnimationFrame(tick);
        };

        window.addEventListener("pointermove", onPointerMove, { passive: true });
        document.addEventListener("pointerleave", onPointerLeave);
        rafId = window.requestAnimationFrame(tick);

        return () => {
            window.cancelAnimationFrame(rafId);
            window.removeEventListener("pointermove", onPointerMove);
            document.removeEventListener("pointerleave", onPointerLeave);
        };
    }, []);

    return (
        <div
            ref={stageRef}
            className={`relative flex items-center justify-center select-none ${className}`}
            style={{ width: size * 1.45, height: size * 1.45 }}
        >
            {/* White + Cyan ambient glow (Option 3B) */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full blur-2xl"
                style={{ background: "var(--dp-login-glow)" }}
            />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute rounded-full border border-cyan-300/20"
                style={{ width: size * 1.18, height: size * 1.18 }}
            />

            {/* Mouse-tracked 3D bot wrapper */}
            <div
                ref={botRef}
                className="relative flex items-center justify-center will-change-transform"
                style={{ width: size, height: size, transformStyle: "preserve-3d" }}
            >
                <img
                    src={src}
                    alt={alt}
                    width={size}
                    height={size}
                    loading="eager"
                    decoding="async"
                    draggable={false}
                    className="h-full w-full object-contain drop-shadow-[0_18px_40px_rgba(56,189,248,0.26)]"
                />
                <div
                    ref={glintRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full mix-blend-screen"
                />
            </div>
        </div>
    );
}