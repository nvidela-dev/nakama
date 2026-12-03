"use client";

import type { StyleTheme } from "@/shared/ui/style-theme";
import { useEffect, useRef } from "react";

const wash = {
  day: { color: "192, 160, 130", opacity: 0.34 },
  night: { color: "215, 160, 113", opacity: 0.44 },
};

export function WorkspaceWave({ theme }: { theme: StyleTheme }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    // The signed-out welcome has its own wave. Do not load a second one behind
    // it, or load this renderer when accessibility preferences hide the canvas.
    const visible = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      visible.disconnect();
      void import("../welcome/dot-wave").then(({ mountDotWave }) => {
        if (active) cleanup = mountDotWave(canvas, wash[theme]);
      });
    });
    visible.observe(canvas);
    return () => {
      active = false;
      visible.disconnect();
      cleanup?.();
    };
  }, [theme]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      data-workspace-wave
      className="pointer-events-none absolute inset-0 -z-10 size-full [@media(prefers-reduced-transparency:reduce)]:hidden forced-colors:hidden"
    />
  );
}
