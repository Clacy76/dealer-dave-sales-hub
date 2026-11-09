import { useRef, type ReactNode } from "react";
import coupe from "@/assets/floating-concept-coupe.webp";

/** Decorative branding only; never a replacement for the customer's vehicle. */
export function FloatingCarHero({ children }: { children: ReactNode }) {
  const car = useRef<HTMLImageElement>(null);
  return (
    <section className="floating-car-hero" onPointerMove={(event) => {
      if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const bounds = event.currentTarget.getBoundingClientRect();
      const x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 8;
      const y = ((event.clientY - bounds.top) / bounds.height - 0.5) * 5;
      if (car.current) car.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }} onPointerLeave={() => { if (car.current) car.current.style.transform = ""; }}>
      <div className="floating-car-copy">{children}</div>
      <div className="floating-car-stage" aria-hidden="true">
        <div className="floating-car-window" />
        <div className="floating-car-floor" />
        <img ref={car} src={coupe} alt="" width={1286} height={518} fetchPriority="high" decoding="async" className="floating-car-image" />
      </div>
    </section>
  );
}