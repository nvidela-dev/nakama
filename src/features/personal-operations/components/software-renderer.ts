import * as T from "three";
// A low-power projected-geometry fallback for machines without WebGL. All objects
// still have world-space 3D coordinates, orbit, zoom and raycast selection.
export class SoftwareRenderer {
  readonly domElement = document.createElement("canvas");
  private ctx = this.domElement.getContext("2d")!;
  private w = 1;
  private h = 1;
  private signature = "";
  setSize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.domElement.width = w;
    this.domElement.height = h;
    this.domElement.style.width = w + "px";
    this.domElement.style.height = h + "px";
    this.signature = "";
  }
  render(scene: T.Scene, camera: T.OrthographicCamera) {
    camera.updateMatrixWorld();
    scene.updateMatrixWorld(true);
    const sig = [
      ...camera.matrixWorld.elements,
      ...camera.projectionMatrix.elements,
      this.w,
      this.h,
    ]
      .map((n) => n.toFixed(4))
      .join(",");
    if (sig === this.signature) return;
    this.signature = sig;
    const ctx = this.ctx,
      w = this.w,
      h = this.h;
    ctx.fillStyle = "#20242a";
    ctx.fillRect(0, 0, w, h);
    const faces: { p: number[][]; depth: number; fill: string; alpha: number }[] = [],
      sprites: T.Sprite[] = [];
    const points = new Map<number, T.Vector3>();
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3(),
      normal = new T.Vector3(),
      sun = new T.Vector3(0.45, 1, -0.3).normalize(),
      v = new T.Vector3();
    function point(p: T.Vector3) {
      const q = p.clone().project(camera);
      return [((q.x + 1) * w) / 2, ((1 - q.y) * h) / 2, q.z];
    }
    scene.traverseVisible((o) => {
      if (o instanceof T.Sprite) {
        sprites.push(o);
        return;
      }
      if (!(o instanceof T.Mesh) && !(o instanceof T.LineSegments)) return;
      if (o instanceof T.LineSegments) return;
      const geo = o.geometry as T.BufferGeometry,
        pos = geo.getAttribute("position"),
        index = geo.index,
        material = o.material;
      if (!pos || Array.isArray(material) || !(material instanceof T.MeshStandardMaterial)) return;
      points.clear();
      const world = (i: number) => {
        let p = points.get(i);
        if (!p) {
          p = new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          points.set(i, p);
        }
        return p;
      };
      const count = index?.count ?? pos.count;
      for (let i = 0; i < count; i += 3) {
        const pa = world(index ? index.getX(i) : i),
          pb = world(index ? index.getX(i + 1) : i + 1),
          pc = world(index ? index.getX(i + 2) : i + 2);
        a.subVectors(pb, pa);
        b.subVectors(pc, pa);
        normal.crossVectors(a, b).normalize();
        c.copy(pa)
          .add(pb)
          .add(pc)
          .multiplyScalar(1 / 3);
        v.subVectors(camera.position, c);
        if (normal.dot(v) < 0 && material.opacity >= 1) continue;
        const projected = [point(pa), point(pb), point(pc)];
        const shade = 0.62 + Math.max(0, normal.dot(sun)) * 0.38;
        const col = material.color.clone().multiplyScalar(shade);
        faces.push({
          p: projected,
          depth: (projected[0]![2]! + projected[1]![2]! + projected[2]![2]!) / 3,
          fill: "#" + col.getHexString(),
          alpha: material.opacity,
        });
      }
    });
    faces.sort((a, b) => b.depth - a.depth);
    for (const face of faces) {
      const [a, b, c] = face.p;
      ctx.globalAlpha = face.alpha;
      ctx.fillStyle = face.fill;
      ctx.strokeStyle = face.fill;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(a![0]!, a![1]!);
      ctx.lineTo(b![0]!, b![1]!);
      ctx.lineTo(c![0]!, c![1]!);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    scene.traverseVisible((o) => {
      if (!(o instanceof T.LineSegments)) return;
      const pos = o.geometry.getAttribute("position");
      ctx.strokeStyle = "#ff9145";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < pos.count; i += 2) {
        const a = point(new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)),
          b = point(new T.Vector3().fromBufferAttribute(pos, i + 1).applyMatrix4(o.matrixWorld));
        ctx.moveTo(a[0]!, a[1]!);
        ctx.lineTo(b[0]!, b[1]!);
      }
      ctx.stroke();
    });
    const scale = (w / (camera.right - camera.left)) * camera.zoom;
    for (const sprite of sprites) {
      const p = point(sprite.getWorldPosition(new T.Vector3()));
      const image = sprite.material.map?.image;
      if (!(image instanceof HTMLCanvasElement || image instanceof HTMLImageElement)) continue;
      const ww = sprite.scale.x * scale,
        hh = sprite.scale.y * scale;
      ctx.drawImage(image, p[0]! - ww / 2, p[1]! - hh / 2, ww, hh);
    }
  }
  dispose() {}
}
