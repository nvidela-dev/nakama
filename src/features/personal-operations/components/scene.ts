import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { House, Item, Room } from "../model";
import { isDue, routineIncludes } from "../model";
import { SoftwareRenderer } from "./software-renderer";
const colors = { wood: 0xb58d60, tile: 0x7e7772, balcony: 0x898d8a };
export type CameraPose = {
  view: "3d" | "top";
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
};
export function mountScene(
  host: HTMLElement,
  house: House,
  select: (id: string) => void,
  selected: string | null,
  full: boolean,
  view: "3d" | "top",
  showFurniture: boolean,
  showAlarms: boolean,
  pose: { current: CameraPose | null },
) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x20242a);
  let renderer: T.WebGLRenderer | SoftwareRenderer;
  try {
    const glCanvas = document.createElement("canvas");
    const context = glCanvas.getContext("webgl2", { antialias: true });
    if (!context) throw Error("WebGL unavailable");
    const gl = new T.WebGLRenderer({ canvas: glCanvas, context, antialias: true, alpha: false });
    gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = T.PCFSoftShadowMap;
    gl.outputColorSpace = T.SRGBColorSpace;
    renderer = gl;
  } catch {
    renderer = new SoftwareRenderer();
  }
  host.append(renderer.domElement);
  const camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 150);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minZoom = 0.38;
  controls.maxZoom = 4;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  scene.add(new T.HemisphereLight(0xffffff, 0x55483e, 2.1));
  const sun = new T.DirectionalLight(0xfff2da, 3);
  sun.position.set(7, 15, -5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 22;
  sun.shadow.camera.bottom = -22;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  const mat = (c: T.ColorRepresentation, opacity = 1) =>
    new T.MeshStandardMaterial({ color: c, roughness: 0.82, transparent: opacity < 1, opacity });
  const label = (s: string, color = "#f6f4ed") => {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 96;
    const x = c.getContext("2d")!;
    x.font = "bold 48px Arial";
    x.textAlign = "center";
    x.fillStyle = "rgba(20,22,25,.91)";
    x.beginPath();
    x.roundRect(10, 10, 492, 76, 20);
    x.fill();
    x.fillStyle = color;
    x.fillText(s, 256, 63, 470);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    const sp = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false }));
    sp.scale.set(2.6, 0.49, 1);
    return sp;
  };
  const alarm = (n: number) => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d")!;
    x.fillStyle = "#e88c4d";
    x.beginPath();
    x.arc(64, 64, 56, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = "#26272b";
    x.lineWidth = 7;
    x.stroke();
    x.font = "bold 65px Arial";
    x.textAlign = "center";
    x.fillStyle = "#191a1f";
    x.fillText(String(n), 64, 87);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false }));
  };
  function box(
    p: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: T.ColorRepresentation,
    opacity = 1,
  ) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(c, opacity));
    m.position.set(x, y, z);
    m.castShadow = opacity === 1;
    m.receiveShadow = true;
    p.add(m);
    return m;
  }
  function cyl(
    p: T.Object3D,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    c: T.ColorRepresentation,
  ) {
    const m = new T.Mesh(new T.CylinderGeometry(r, r, h, 18), mat(c));
    m.position.set(x, y, z);
    m.castShadow = true;
    p.add(m);
    return m;
  }
  function sphere(
    p: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: T.ColorRepresentation,
  ) {
    const m = new T.Mesh(new T.SphereGeometry(1, 16, 12), mat(c));
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    p.add(m);
    m.castShadow = true;
    return m;
  }
  const clickable: T.Object3D[] = [];

  function group(id: string, x: number, z: number, rot = 0) {
    const a = new T.Group();
    a.position.set(x, 0, z);
    a.rotation.y = rot;
    a.userData.id = id;
    scene.add(a);
    clickable.push(a);

    return a;
  }
  const canvasTexture = (type: Room["finish"]) => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const q = c.getContext("2d")!;
    q.fillStyle = type === "wood" ? "#a78054" : type === "tile" ? "#746a65" : "#97978d";
    q.fillRect(0, 0, 256, 256);
    if (type === "wood") {
      for (let yy = -64; yy < 320; yy += 32)
        for (let xx = -64; xx < 320; xx += 64) {
          q.save();
          q.translate(xx + (yy % 64 === 0 ? 0 : 32), yy);
          q.rotate(Math.PI / 4);
          q.fillStyle =
            ["#b48b5e", "#c29b71", "#a77c52", "#bc956a"][((Math.abs(xx + yy) / 32) | 0) % 4] ??
            "#b48b5e";
          q.fillRect(0, 0, 64, 15);
          q.strokeStyle = "#94704c";
          q.strokeRect(0, 0, 64, 15);
          q.restore();
        }
    } else {
      q.strokeStyle = "#514e4a";
      q.lineWidth = 2;
      for (let i = 0; i < 256; i += 64) {
        q.beginPath();
        q.moveTo(i, 0);
        q.lineTo(i, 256);
        q.moveTo(0, i);
        q.lineTo(256, i);
        q.stroke();
      }
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  };
  const textures = {
    wood: canvasTexture("wood"),
    tile: canvasTexture("tile"),
    balcony: canvasTexture("balcony"),
  };
  for (const r of house.rooms) {
    const floor = group("floor-" + r.id, r.x + r.w / 2, r.z + r.d / 2);
    const b = box(floor, 0, -0.12, 0, r.w, 0.2, r.d, colors[r.finish]);
    const tx = textures[r.finish].clone();
    tx.repeat.set(r.w / 2, r.d / 2);
    tx.needsUpdate = true;
    (b.material as T.MeshStandardMaterial).map = tx;
    const walls = new T.Group();
    scene.add(walls);
    const height = full ? 2.6 : 0.62;
    for (const side of ["n", "s", "e", "w"] as const) {
      const horizontal = side === "n" || side === "s";
      const length = horizontal ? r.w : r.d;
      const fixed = side === "n" ? r.z : side === "s" ? r.z + r.d : side === "w" ? r.x : r.x + r.w;
      const offset = horizontal ? r.x : r.z;
      let end = 0;
      const holes = (r.doors ?? [])
        .filter((d) => d.side === side)
        .sort((a, b) => a.offset - b.offset);
      const section = (a: number, b: number) => {
        if (b - a < 0.02) return;
        const middle = offset + (a + b) / 2;
        box(
          walls,
          horizontal ? middle : fixed,
          height / 2 - 0.01,
          horizontal ? fixed : middle,
          horizontal ? b - a : 0.09,
          height,
          horizontal ? 0.09 : b - a,
          0xe7e1d6,
        );
      };
      for (const h of holes) {
        section(end, Math.max(end, h.offset - h.width / 2));
        end = Math.min(length, h.offset + h.width / 2);
      }
      section(end, length);
    }
    const l = label(r.name.toUpperCase());
    l.position.set(r.x + r.w / 2, full ? 2.95 : 0.19, r.z + r.d / 2);
    scene.add(l);
  }
  function make(i: Item) {
    const r = house.rooms.find((r) => r.id === i.room);
    if (!r || i.kind === "floor") return;
    const g = group(i.id, r.x + i.x, r.z + i.z, i.rot ?? 0);
    const w = i.w,
      d = i.d,
      h = i.h ?? 0.72;
    const c = i.color ?? "#aa8766";
    const B = (
      x: number,
      y: number,
      z: number,
      W: number,
      H: number,
      D: number,
      C: T.ColorRepresentation,
      op = 1,
    ) => box(g, x, y, z, W, H, D, C, op);
    const soft = (
      x: number,
      y: number,
      z: number,
      W: number,
      H: number,
      D: number,
      C: T.ColorRepresentation,
      r = 0.07,
    ) => {
      const m = new T.Mesh(
        new RoundedBoxGeometry(W, H, D, 3, Math.min(r, W / 3, H / 3, D / 3)),
        mat(C),
      );
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const legs = (y = 0.3) => {
      for (const x of [-w * 0.4, w * 0.4])
        for (const z of [-d * 0.37, d * 0.37]) B(x, y / 2, z, 0.055, y, 0.055, 0x2c2d2e);
    };
    switch (i.kind) {
      case "rug":
        B(0, 0.015, 0, w, 0.028, d, c);
        break;
      case "sofa":
        soft(0, 0.22, 0, w, 0.4, d, c, 0.13);
        soft(0, 0.65, -d * 0.36, w, 0.74, d * 0.27, c, 0.13);
        for (const x of [-w * 0.44, w * 0.44]) soft(x, 0.44, 0, w * 0.15, 0.48, d, c, 0.12);
        for (let j = -1; j <= 1; j++) {
          soft(j * w * 0.245, 0.46, d * 0.02, w * 0.24, 0.17, d * 0.67, c, 0.09);
          const back = soft(j * w * 0.245, 0.83, -d * 0.27, w * 0.24, 0.48, 0.23, c, 0.12);
          back.rotation.x = -0.12;
        }
        for (const x of [-w * 0.39, w * 0.39])
          for (const z of [-d * 0.38, d * 0.38]) B(x, 0.045, z, 0.13, 0.09, 0.13, 0x463a31);
        break;
      case "bed":
        B(0, 0.16, 0, w, 0.3, d, 0x53473f);
        B(0, 0.41, 0, w, 0.22, d, "#e9e6db");
        soft(0, 0.77, -d * 0.47, w, 1.44, 0.15, c, 0.055);
        B(0, 0.55, d * 0.12, w * 0.98, 0.15, d * 0.72, 0xbdc5c6);
        for (const x of [-w * 0.25, w * 0.25])
          soft(x, 0.59, -d * 0.29, w * 0.42, 0.15, d * 0.22, 0xf7f6f2, 0.07);
        break;
      case "desk":
      case "table":
        legs(h - 0.08);
        B(0, h, 0, w, 0.1, d, c);
        if (i.kind === "desk") {
          if (i.variant === "music") {
            for (const x of [-w * 0.36, w * 0.36]) {
              B(x, h + 0.23, -d * 0.27, w * 0.15, 0.39, 0.25, 0x242529);
              const cone = cyl(g, x, h + 0.21, -d * 0.12, w * 0.057, 0.04, 0xd9a62d);
              cone.rotation.x = Math.PI / 2;
              cyl(g, x, h + 0.21, -d * 0.09, w * 0.025, 0.045, 0x30343a).rotation.x = Math.PI / 2;
            }
            B(0, h + 0.075, d * 0.1, w * 0.52, 0.055, d * 0.3, 0xe4e2d8);
            for (let j = 0; j < 11; j++)
              B(
                -w * 0.23 + j * w * 0.046,
                h + 0.112,
                d * 0.1,
                w * 0.035,
                0.012,
                d * 0.24,
                0x343536,
              );
            B(w * 0.12, h + 0.16, -d * 0.19, 0.3, 0.3, 0.05, 0x252830);
          } else {
            soft(0, h + 0.31, -d * 0.24, w * 0.66, 0.48, 0.065, 0x14181e, 0.025);
            B(0, h + 0.12, -d * 0.24, 0.085, 0.26, 0.08, 0x202125);
            B(0, h + 0.055, -d * 0.24, w * 0.26, 0.045, 0.26, 0x242628);
            B(-w * 0.1, h + 0.07, d * 0.12, w * 0.4, 0.045, d * 0.18, 0x23262a);
            soft(w * 0.3, h + 0.09, d * 0.1, 0.15, 0.075, 0.2, 0x252627, 0.035);
            if (i.variant === "work") {
              B(w * 0.41, h - 0.33, -d * 0.03, w * 0.23, 0.66, d * 0.86, 0x24262a);
              for (let j = 0; j < 3; j++)
                B(w * 0.41, h - 0.1 - j * 0.19, d * 0.43, w * 0.19, 0.035, 0.025, 0xb2b2b2);
              B(-w * 0.37, h + 0.1, -d * 0.18, w * 0.18, 0.045, 0.29, 0x3c4047);
            }
          }
        }
        break;
      case "chair":
        legs(0.38);
        B(0, 0.42, 0, w, 0.11, d, c);
        B(0, 0.76, -d * 0.4, w, 0.62, 0.09, c);
        break;
      case "tv":
        if (i.variant === "media") {
          B(0, 0.05, 0, w, 0.1, d, c);
          B(0, 0.6, 0, w, 0.085, d, c);
          for (const x of [-w * 0.47, 0, w * 0.47]) B(x, 0.3, 0, 0.075, 0.52, d, c);
          B(0, 0.3, -d * 0.43, w, 0.51, 0.06, c);
          B(0, 0.26, 0, w, 0.055, d, c);
          B(-w * 0.27, 0.11, d * 0.06, w * 0.3, 0.13, 0.23, 0x191b21);
          B(w * 0.28, 0.39, d * 0.03, w * 0.3, 0.1, 0.2, 0x34373b);
        } else {
          soft(0, 0.3, 0, w, 0.6, d, c, 0.025);
          for (let q = 0; q < 3; q++) {
            B(0, 0.11 + q * 0.18, d * 0.51, w * 0.92, 0.16, 0.035, c);
            B(0, 0.13 + q * 0.18, d * 0.54, w * 0.32, 0.025, 0.035, 0x534a40);
          }
        }
        soft(0, 0.91, -d * 0.07, w * 0.94, 0.54, 0.055, 0x111317, 0.02);
        B(0, 0.65, 0, 0.14, 0.19, 0.13, 0x25252a);
        break;
      case "dresser":
      case "cabinet":
      case "wardrobe":
      case "fridge":
      case "washer":
        B(0, h / 2, 0, w, h, d, c);
        if (i.kind === "washer") {
          cyl(g, 0, h * 0.52, d * 0.51, 0.3, 0.045, 0x333f48).rotation.x = Math.PI / 2;
        } else {
          const n = i.kind === "wardrobe" || i.kind === "fridge" ? 2 : 3;
          for (let j = 0; j < n; j++) {
            if (i.kind === "wardrobe") {
              B(((j - 0.5) * w) / 2, h / 2, d / 2 + 0.02, w * 0.47, h * 0.96, 0.04, c);
              B(((j - 0.5) * w) / 2, h * 0.5, d / 2 + 0.055, 0.045, 0.3, 0.035, 0x828080);
            } else {
              B(0, ((j + 0.5) * h) / n, d / 2 + 0.02, w * 0.96, (h / n) * 0.92, 0.04, c);
              B(0, ((j + 0.6) * h) / n, d / 2 + 0.055, w * 0.3, 0.033, 0.04, 0x343436);
            }
          }
        }
        break;
      case "shelf":
        for (const x of [-w * 0.46, w * 0.46]) B(x, h / 2, 0, 0.07, h, d, c);
        for (let j = 0; j < 4; j++) {
          B(0, (j * h) / 3, 0, w, 0.065, d, c);
          if (j > 0)
            for (let k = 0; k < 4; k++)
              B(
                -w * 0.34 + k * w * 0.17,
                ((j - 1) * h) / 3 + 0.16,
                -d * 0.1,
                w * 0.12,
                0.28,
                d * 0.5,
                [0x8a6748, 0xefe2cd, 0x464e5b, 0x59746b][k] ?? 0x555555,
              );
        }
        break;
      case "guitars":
        B(0, 0.08, 0, w, 0.12, d, 0x222222);
        for (let j = 0; j < 3; j++) {
          const x = ((j - 1) * w) / 3;
          const cc = [0x713b1f, 0xc58e32, 0x9e8052][j] ?? 0x713b1f;
          sphere(g, x, 0.3, 0, 0.15, 0.27, 0.064, cc);
          B(x, 0.68, 0, 0.055, 0.58, 0.045, cc);
          B(x, 0.98, 0, 0.105, 0.16, 0.045, cc);
        }
        break;
      case "plant": {
        const plant = i.variant ?? "leafy";
        const potH = plant === "hanging" ? 0.24 : 0.31,
          radius = Math.min(w, d) * 0.38;
        const pot = new T.Mesh(new T.CylinderGeometry(radius, radius * 0.8, potH, 24), mat(c));
        pot.position.y = potH / 2;
        g.add(pot);
        const dirt = cyl(g, 0, potH + 0.006, 0, radius * 0.84, 0.024, 0x534336);
        dirt.receiveShadow = true;
        if (plant === "snake") {
          for (let j = 0; j < 9; j++) {
            const a = j * 2.4,
              len = 0.38 + (j % 4) * 0.18,
              leaf = new T.Shape();
            leaf.moveTo(0, 0);
            leaf.quadraticCurveTo(-0.11, len * 0.48, -0.026, len);
            leaf.quadraticCurveTo(0.105, len * 0.5, 0, 0);
            const leafMat = mat(j % 2 ? 0x587b43 : 0x305b3a);
            leafMat.side = T.DoubleSide;
            const m = new T.Mesh(new T.ShapeGeometry(leaf, 8), leafMat);
            m.position.set(Math.cos(a) * radius * 0.55, potH, Math.sin(a) * radius * 0.55);
            m.rotation.y = a;
            m.rotation.z = Math.sin(a) * 0.24;
            g.add(m);
            const stripe = new T.Mesh(new T.ShapeGeometry(leaf, 6), mat(0x9ba653));
            stripe.material.side = T.DoubleSide;
            stripe.scale.set(0.15, 0.91, 1);
            stripe.position.set(0.01, 0.015, 0.004);
            m.add(stripe);
          }
        } else if (plant === "zz" || plant === "rubber") {
          const branches = plant === "zz" ? 7 : 4;
          for (let j = 0; j < branches; j++) {
            const a = j * 2.4,
              len = (plant === "zz" ? 0.46 : 0.64) + (j % 3) * 0.15;
            const stem = cyl(
              g,
              Math.cos(a) * radius * 0.22,
              potH + len * 0.48,
              Math.sin(a) * radius * 0.22,
              0.012,
              len,
              0x537447,
            );
            stem.rotation.z = Math.sin(a) * 0.2;
            for (let k = 0; k < 4; k++) {
              const yy = potH + 0.12 + k * len * 0.23,
                spread = 0.1 + k * 0.025;
              const leaf = sphere(
                g,
                Math.cos(a) * spread,
                yy,
                Math.sin(a) * spread,
                plant === "rubber" ? 0.14 : 0.1,
                0.045,
                plant === "rubber" ? 0.086 : 0.065,
                j % 2 ? 0x527744 : 0x315c39,
              );
              leaf.rotation.y = a;
              leaf.rotation.z = 0.3;
              const leaf2 = sphere(
                g,
                -Math.cos(a) * spread,
                yy + 0.07,
                -Math.sin(a) * spread,
                0.105,
                0.043,
                0.064,
                0x416840,
              );
              leaf2.rotation.y = a;
              leaf2.rotation.z = -0.25;
            }
          }
        } else {
          for (let j = 0; j < 10; j++) {
            const a = j * 2.4;
            const leaf = sphere(
              g,
              Math.cos(a) * w * 0.27,
              potH + 0.08 + (j % 3) * 0.14,
              Math.sin(a) * d * 0.25,
              0.13,
              0.16,
              0.06,
              j % 2 ? 0x6e904a : 0x385f3d,
            );
            leaf.rotation.y = a;
            leaf.rotation.z = Math.sin(a) * 0.5;
          }
        }
        if (plant === "hanging") {
          g.position.y = 1.45;
          for (let j = 0; j < 3; j++) {
            const a = j * 2.1;
            const line = cyl(
              g,
              Math.cos(a) * radius * 0.4,
              0.61,
              Math.sin(a) * radius * 0.4,
              0.009,
              0.72,
              0x665b49,
            );
            line.rotation.z = Math.sin(a) * 0.15;
          }
        }
        break;
      }
      case "window":
        B(0, 1.35, 0, w, 1.18, 0.045, 0x9ebcca, 0.46);
        for (const x of [-w / 2, 0, w / 2]) B(x, 1.35, 0, 0.065, 1.25, 0.07, 0xc9ced2);
        for (const y of [0.75, 1.95]) B(0, y, 0, w, 0.065, 0.07, 0xc9ced2);
        break;
      case "counter":
        B(0, 0.44, 0, w, 0.88, d, c);
        B(0, 0.92, 0, w + 0.03, 0.1, d + 0.04, 0xb97a50);
        for (let j = 0; j < Math.max(2, Math.round(w)); j++) {
          const n = Math.max(2, Math.round(w));
          B(-w / 2 + ((j + 0.5) * w) / n, 0.46, d / 2 + 0.02, (w / n) * 0.95, 0.82, 0.04, 0x55453b);
          B(-w / 2 + ((j + 0.5) * w) / n, 0.71, d / 2 + 0.05, (w / n) * 0.4, 0.035, 0.04, 0xadabab);
        }
        B(0, 1.76, -d * 0.22, w, 0.58, d * 0.55, 0x54473e);
        break;
      case "sink":
        if (i.variant === "vanity") {
          B(0, 0.43, 0, w, 0.8, d, 0xe7e3d7);
          B(0, 0.86, 0, w + 0.04, 0.1, d + 0.04, 0xe9e3d5);
          sphere(g, 0, 1.02, 0, w * 0.35, 0.14, d * 0.44, 0x88aaa6);
          sphere(g, 0, 1.11, 0, w * 0.29, 0.035, d * 0.33, 0x547d79);
        } else {
          B(0, 0.93, 0, w, 0.07, d, c);
          soft(0, 0.975, 0, w * 0.68, 0.035, d * 0.68, 0x56616a, 0.025);
          B(-w * 0.4, 1.05, -d * 0.03, 0.12, 0.15, 0.19, 0x9fa4aa);
        }
        B(0, 1.1, -d * 0.35, 0.055, 0.25, 0.055, 0xbcc6cb);
        B(0, 1.22, -d * 0.18, 0.05, 0.05, 0.3, 0xbcc6cb);
        break;
      case "stove":
        B(0, 0.48, 0, w, 0.96, d, 0x333638);
        B(0, 0.98, 0, w, 0.05, d, 0x242628);
        for (const x of [-w * 0.24, w * 0.24])
          for (const z of [-d * 0.24, d * 0.24]) cyl(g, x, 1.015, z, w * 0.16, 0.035, 0x111418);
        break;
      case "shower":
        B(0, 0.04, 0, w, 0.08, d, 0xd9dcd9);
        B(0, 0.95, d / 2, w, 1.8, 0.055, 0x7fa9af, 0.42);
        B(-w / 2, 0.95, 0, 0.05, 1.8, d, 0x7fa9af, 0.36);
        for (const x of [-w / 2, 0, w / 2]) B(x, 0.95, d / 2, 0.045, 1.8, 0.065, 0xd0d7d9);
        B(0, 1.85, d / 2, w, 0.07, 0.07, 0xd0d7d9);
        B(0, 1.7, -d * 0.36, 0.04, 0.55, 0.04, 0xbfcbd1);
        cyl(g, 0, 1.98, -d * 0.25, 0.13, 0.06, 0xa9b9bd);
        break;
      case "toilet":
      case "bidet": {
        soft(0, 0.18, -d * 0.07, w * 0.58, 0.28, d * 0.55, 0xf0eee7, 0.08);
        sphere(g, 0, 0.37, d * 0.08, w * 0.46, 0.25, d * 0.43, 0xf3f1ea);
        const ring = new T.Mesh(new T.TorusGeometry(1, 0.11, 12, 32), mat(0xf8f7f2));
        ring.rotation.x = Math.PI / 2;
        ring.scale.set(w * 0.33, d * 0.32, 0.4);
        ring.position.set(0, 0.57, d * 0.08);
        g.add(ring);
        sphere(g, 0, 0.55, d * 0.08, w * 0.26, 0.02, d * 0.25, 0x849396);
        if (i.kind === "toilet") {
          soft(0, 0.72, -d * 0.38, w * 0.86, 0.43, d * 0.29, 0xf3f2eb, 0.04);
          B(w * 0.26, 0.95, -d * 0.38, 0.09, 0.025, 0.055, 0xb1b3b8);
        } else {
          B(0, 0.65, -d * 0.31, 0.06, 0.17, 0.06, 0xbcc6cb);
          B(0, 0.74, -d * 0.21, 0.05, 0.035, 0.18, 0xbcc6cb);
        }
        break;
      }
      case "rack":
        B(0, 0.08, 0, w, 0.08, d, c);
        for (let j = 0; j < 3; j++) B(0, 0.22 + j * 0.17, 0, w, 0.04, d, c);
        break;
      case "ac":
        B(0, 2.28, 0, w, 0.3, 0.2, "#e5e4df");
        break;
      case "poster":
        B(0, h, 0, w, 0.6, 0.045, 0x27272b);
        B(0, h, 0.027, w * 0.9, 0.54, 0.008, c);
        B(0, h + 0.04, 0.036, w * 0.65, 0.2, 0.005, 0xb8aa95);
        B(0, h - 0.09, 0.036, w * 0.48, 0.04, 0.005, 0x4e626c);
        break;
      case "mirror":
        B(0, h, 0, w, 0.8, 0.05, 0xb8b9b4);
        B(0, h, 0.033, w * 0.92, 0.74, 0.016, 0x9fb5c5, 0.78);
        break;
      case "lamp":
        if (i.variant === "pendant") {
          g.position.y = 1.95;
          cyl(g, 0, 0.26, 0, 0.02, 0.5, 0x322b22);
          sphere(g, 0, 0, 0, w * 0.4, 0.44, d * 0.4, c);
          for (let j = 0; j < 12; j++) {
            const a = (j * Math.PI) / 6;
            const rib = cyl(
              g,
              Math.cos(a) * w * 0.39,
              0,
              Math.sin(a) * d * 0.39,
              0.014,
              0.7,
              0x745939,
            );
            rib.rotation.z = 0.16;
          }
        } else {
          cyl(g, 0, 0.035, 0, w * 0.35, 0.07, 0x302e2b);
          cyl(g, 0, 0.5, 0, 0.025, 1.0, 0x302e2b);
          cyl(g, 0, 1.08, 0, w * 0.47, 0.46, c);
        }
        break;
      case "fan":
        cyl(g, 0, 0.05, 0, w * 0.45, 0.1, 0x272a2c);
        cyl(g, 0, 0.55, 0, 0.03, 0.98, 0x343639);
        {
          const ring = new T.Mesh(new T.TorusGeometry(w * 0.45, 0.018, 10, 40), mat(0x23272a));
          ring.position.set(0, 1.18, 0);
          g.add(ring);
          for (let j = 0; j < 3; j++) {
            const a = (j * Math.PI * 2) / 3;
            const blade = soft(
              Math.sin(a) * w * 0.18,
              1.18 + Math.cos(a) * w * 0.18,
              0,
              w * 0.21,
              w * 0.49,
              0.029,
              0x34383b,
              0.02,
            );
            blade.rotation.z = -a + 0.25;
          }
        }
        break;
      case "microwave":
        soft(0, 1.42, 0, w, 0.39, d, 0x24272a, 0.025);
        B(-w * 0.09, 1.42, d * 0.51, w * 0.66, 0.29, 0.022, 0x12161b);
        B(w * 0.34, 1.43, d * 0.52, w * 0.18, 0.3, 0.028, 0x43454a);
        for (let j = 0; j < 4; j++)
          B(w * 0.34, 1.33 + j * 0.058, d * 0.54, w * 0.09, 0.023, 0.015, 0x9b9fa1);
        break;
      case "hatstand":
        cyl(g, 0, 0.04, 0, w * 0.4, 0.08, c);
        cyl(g, 0, 0.8, 0, 0.035, 1.6, c);
        for (let j = 0; j < 3; j++) {
          const a = j * 2.09;
          const arm = cyl(
            g,
            Math.cos(a) * 0.13,
            1.31 + j * 0.04,
            Math.sin(a) * 0.13,
            0.025,
            0.32,
            c,
          );
          arm.rotation.z = Math.sin(a) * 0.9;
          arm.rotation.x = Math.cos(a) * 0.9;
          sphere(
            g,
            Math.cos(a) * 0.2,
            1.42 + j * 0.03,
            Math.sin(a) * 0.2,
            0.16,
            0.1,
            0.13,
            0x3a3936,
          );
        }
        break;
      case "speaker":
        soft(0, h * 0.5, 0, w, h, d, c, 0.025);
        cyl(g, 0, h * 0.38, d * 0.51, w * 0.32, 0.025, 0xd2a332).rotation.x = Math.PI / 2;
        break;
      case "door": {
        B(0, h / 2, 0, w, h, d, c);
        const entry = label(i.name.toUpperCase(), "#ffb575");
        entry.position.set(0, h + 0.3, 0);
        entry.scale.set(2.25, 0.45, 1);
        g.add(entry);
        break;
      }
      default:
        B(0, h / 2, 0, w, h, d, c);
    }
    if (!showFurniture && i.kind !== "window" && i.kind !== "door") g.visible = false;
  }
  for (const item of house.items) make(item);
  const active = (showAlarms ? house.items : []).filter((i) =>
    house.routines.some((t) => t.item === i.id && isDue(t, house)),
  );
  for (const i of active) {
    const r = house.rooms.find((r) => r.id === i.room)!;
    if (!r) continue;
    const marker = group(i.id, r.x + i.x, r.z + i.z);
    const sp = alarm(house.routines.filter((t) => t.item === i.id && isDue(t, house)).length);
    sp.position.set(
      i.kind === "floor" ? -i.w * 0.3 : 0,
      Math.max(i.h ?? 0.7, 1.15) + 0.6,
      i.kind === "floor" ? -i.d * 0.25 : 0,
    );
    sp.scale.set(0.42, 0.42, 1);
    marker.add(sp);
  }
  if (selected) {
    const related = new Set([
      selected,
      ...house.routines.filter((t) => routineIncludes(t, selected)).flatMap((t) => t.targets ?? []),
    ]);
    for (const id of related) {
      const i = house.items.find((i) => i.id === id);
      const r = i && house.rooms.find((r) => r.id === i.room);
      if (i && r) {
        const edge = new T.LineSegments(
          new T.EdgesGeometry(
            new T.BoxGeometry(
              i.w + 0.07,
              i.kind === "floor" ? 0.07 : (i.h ?? 1.25) + 0.1,
              i.d + 0.07,
            ),
          ),
          new T.LineBasicMaterial({ color: 0xff9145, depthTest: false }),
        );
        edge.position.set(r.x + i.x, i.kind === "floor" ? 0.06 : (i.h ?? 1.25) / 2, r.z + i.z);
        edge.rotation.y = i.rot ?? 0;
        scene.add(edge);
      }
    }
  }
  const minX = Math.min(...house.rooms.map((r) => r.x)),
    maxX = Math.max(...house.rooms.map((r) => r.x + r.w)),
    minZ = Math.min(...house.rooms.map((r) => r.z)),
    maxZ = Math.max(...house.rooms.map((r) => r.z + r.d));
  const target = new T.Vector3((minX + maxX) / 2, 0.1, (minZ + maxZ) / 2);
  const span = Math.max(maxX - minX, maxZ - minZ) + 1.7;
  camera.position
    .copy(target)
    .add(view === "top" ? new T.Vector3(-0.01, 30, 0) : new T.Vector3(15, 19, 18));
  controls.target.copy(target);
  if (pose.current?.view === view) {
    camera.position.fromArray(pose.current.position);
    controls.target.fromArray(pose.current.target);
    camera.zoom = pose.current.zoom;
  }
  controls.update();
  function resize() {
    const ww = Math.max(1, host.clientWidth),
      hh = Math.max(1, host.clientHeight),
      ratio = ww / hh;
    const v = span / Math.min(ratio, 1);
    camera.left = (-v * ratio) / 2;
    camera.right = (v * ratio) / 2;
    camera.top = v / 2;
    camera.bottom = -v / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(ww, hh);
  }
  const obs = new ResizeObserver(resize);
  obs.observe(host);
  resize();
  let frame = 0;
  const render = () => {
    controls.update();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(render);
  };
  render();
  const ray = new T.Raycaster();
  let start: T.Vector2 | null = null;
  const down = (e: PointerEvent) => {
    start = new T.Vector2(e.clientX, e.clientY);
  };
  const up = (e: PointerEvent) => {
    if (!start || start.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 6) return;
    const b = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - b.left) / b.width) * 2 - 1,
        (-(e.clientY - b.top) / b.height) * 2 + 1,
      ),
      camera,
    );
    for (const hit of ray.intersectObjects(
      clickable.filter((o) => o.visible),
      true,
    )) {
      let node: T.Object3D | null = hit.object;
      while (node && !node.userData.id) node = node.parent;
      if (node?.userData.id) {
        select(node.userData.id);
        return;
      }
    }
  };
  renderer.domElement.addEventListener("pointerdown", down);
  renderer.domElement.addEventListener("pointerup", up);
  return () => {
    pose.current = {
      view,
      position: camera.position.toArray(),
      target: controls.target.toArray(),
      zoom: camera.zoom,
    };
    cancelAnimationFrame(frame);
    obs.disconnect();
    controls.dispose();
    renderer.domElement.removeEventListener("pointerdown", down);
    renderer.domElement.removeEventListener("pointerup", up);
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.LineSegments) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if ("map" in m && m.map instanceof T.Texture) m.map.dispose();
          m.dispose();
        }
      }
      if (o instanceof T.Sprite) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
    Object.values(textures).forEach((t) => t.dispose());
    renderer.dispose();
    renderer.domElement.remove();
  };
}
