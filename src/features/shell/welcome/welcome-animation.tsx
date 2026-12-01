"use client";
import { useEffect, useRef } from "react";

export function WelcomeAnimation() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    void import("./dot-wave").then(({ mountDotWave }) => {
      if (active) cleanup = mountDotWave(canvas);
    });
    return () => {
      active = false;
      cleanup?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-welcome-wave
      className="pointer-events-none absolute inset-0 -z-10 size-full"
    />
  );
}
