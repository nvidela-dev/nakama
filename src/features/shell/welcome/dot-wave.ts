import { PerspectiveCamera } from "three/src/cameras/PerspectiveCamera.js";
import { Vector3 } from "three/src/math/Vector3.js";

// Project a regular field through one perspective camera. Distance controls both
// the spacing and size of the dots, so the far ridges stay fine at every width.
export function mountDotWave(
  canvas: HTMLCanvasElement,
  ambient?: { color: string; opacity: number },
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const camera = new PerspectiveCamera(29, 1, 0.1, 100);
  camera.position.set(0, 4.1, 12);
  camera.lookAt(0, 1.85, 0);
  camera.updateMatrixWorld();
  const point = new Vector3();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0,
    height = 0,
    phase = 0,
    frame = 0,
    previous = 0;
  let onscreen = true;

  function draw() {
    if (!ctx || !width || !height) return;
    ctx.clearRect(0, 0, width, height);
    const spacing = width < 600 ? 0.2 : 0.15;
    for (let row = 0; row < 69; row++) {
      const z = -9 + row * 0.2;
      const columns = Math.ceil(((12 - z) * camera.aspect * 0.28 + 0.4) / spacing);
      const alpha = (0.4 + (0.09 * row) / 68) * (ambient?.opacity ?? 1);
      ctx.fillStyle = `rgba(${ambient?.color ?? "45, 45, 45"}, ${alpha})`;
      ctx.beginPath();
      for (let col = -columns; col <= columns; col++) {
        const x = col * spacing;
        const y =
          0.72 * Math.sin(x * 0.86 + z * 0.46 + phase) +
          0.4 * Math.sin(x * 0.49 - z * 0.68 - phase * 0.73) +
          0.13 * Math.cos(x * 0.88 + z * 0.13 + phase * 0.38);
        point.set(x, y, z).project(camera);
        const px = ((point.x + 1) * width) / 2;
        const py = ((1 - point.y) * height) / 2;
        if (px < -3 || px > width + 3 || py > height + 3) continue;
        const radius = Math.max(0.77, Math.min(1.85, (height * 0.025) / (12 - z)));
        ctx.moveTo(px + radius, py);
        ctx.arc(px, py, radius, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }
  function animate(time: number) {
    frame = requestAnimationFrame(animate);
    if (time - previous < 1000 / (ambient ? 12 : 24)) return;
    phase += previous ? Math.min(time - previous, 100) * 0.00016 : 0;
    previous = time;
    draw();
  }
  function schedule() {
    cancelAnimationFrame(frame);
    previous = 0;
    if (!document.hidden && onscreen && !reduced.matches) frame = requestAnimationFrame(animate);
  }
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height || !ctx) return;
    const ratio = Math.min(devicePixelRatio || 1, ambient ? 1.5 : 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    camera.aspect = Math.max(0.9, width / height);
    camera.updateProjectionMatrix();
    draw();
  }
  const intersection = ambient
    ? new IntersectionObserver(([entry]) => {
        if (!entry || entry.isIntersecting === onscreen) return;
        onscreen = entry.isIntersecting;
        schedule();
      })
    : undefined;
  intersection?.observe(canvas);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  reduced.addEventListener("change", schedule);
  document.addEventListener("visibilitychange", schedule);
  resize();
  schedule();
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    intersection?.disconnect();
    reduced.removeEventListener("change", schedule);
    document.removeEventListener("visibilitychange", schedule);
  };
}
