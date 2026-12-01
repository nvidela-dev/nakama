"use client";
import { useEffect } from "react";

export function WelcomeAnimation() {
  useEffect(() => {
    let active = true;
    let cleanup: (() => void) | undefined;
    const canvas = document.querySelector<HTMLCanvasElement>(".nakama-welcome canvas");
    if (canvas) {
      void import("./dot-wave").then(({ mountDotWave }) => {
        if (active) cleanup = mountDotWave(canvas);
      });
    }
    return () => {
      active = false;
      cleanup?.();
    };
  }, []);
  return null;
}
