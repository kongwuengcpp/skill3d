// Camera-facing 2D bean-head character billboards & 2D FX cards on layer NOINK.
import * as THREE from "three";
import { NOINK } from "./ink";
import { cardShade, blobMaterial } from "./cardshade";
import {
  Pen,
  Outfit,
  KID,
  PARENT,
  townsfolk,
  bodyFront,
  bodySide,
  Expr,
  fxBurst,
  fxSplash,
  fxPuff,
  fxCreak,
  fxShadow,
  fxContact,
} from "./toon";
import { SceneMode, TankState, BANG_T } from "./story";

const CW = 600;
const CH = 1000;
const SOLE = 975;
const H_M = 1.75;
const W_M = (H_M * CW) / CH;

const blinkAt = (f: number, seed: number) => {
  const period = 42 + ((seed * 17) % 30);
  const ph = (f + seed * 11) % period;
  return ph >= 0 && ph < 4 ? Math.sin(((ph + 0.5) / 4) * Math.PI) : 0;
};

export class CastManager {
  group = new THREE.Group();
  private cards: { mesh: THREE.Mesh; shadow: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; pen: Pen }[] = [];
  private fxCards: { mesh: THREE.Mesh; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; pen: Pen }[] = [];

  constructor() {
    this.group.layers.set(NOINK);
    const geo = new THREE.PlaneGeometry(W_M, H_M);
    geo.translate(0, (H_M * SOLE) / CH - H_M * 0.5, 0);

    const shGeo = new THREE.PlaneGeometry(1.1, 0.55);
    shGeo.rotateX(-Math.PI / 2);

    const shCanvas = document.createElement("canvas");
    shCanvas.width = 128;
    shCanvas.height = 64;
    const shCtx = shCanvas.getContext("2d")!;
    fxContact(new Pen(shCtx), "rgba(25, 22, 38, 0.42)");
    const shTex = new THREE.CanvasTexture(shCanvas);
    shTex.colorSpace = THREE.SRGBColorSpace;
    const shMat = blobMaterial(shTex);

    for (let i = 0; i < 14; i++) {
      const canvas = document.createElement("canvas");
      canvas.width = CW;
      canvas.height = CH;
      const ctx = canvas.getContext("2d")!;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = cardShade(new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.08, side: THREE.DoubleSide }));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.layers.set(NOINK);
      mesh.visible = false;

      const shadow = new THREE.Mesh(shGeo, shMat);
      shadow.layers.set(NOINK);
      shadow.visible = false;
      this.group.add(mesh, shadow);
      this.cards.push({ mesh, shadow, canvas, tex, pen: new Pen(ctx) });
    }

    const fxGeo = new THREE.PlaneGeometry(2.6, 2.6);
    for (let i = 0; i < 8; i++) {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d")!;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(fxGeo, mat);
      mesh.layers.set(NOINK);
      mesh.visible = false;
      this.group.add(mesh);
      this.fxCards.push({ mesh, canvas, tex, pen: new Pen(ctx) });
    }
  }

  private drawActor(
    idx: number,
    pos: [number, number, number],
    cam: THREE.Camera,
    outfit: Outfit,
    opts: { expr?: Expr; mode?: "march" | "stroll" | "stand" | "sit" | "fall"; phase?: number; side?: boolean; scale?: number; f: number; seed: number; wave?: number; prop?: ["hammer", number] | null }
  ) {
    const c = this.cards[idx];
    if (!c) return;
    const ctx = c.canvas.getContext("2d")!;
    ctx.clearRect(0, 0, CW, CH);
    const bl = blinkAt(opts.f, opts.seed);
    if (opts.side) {
      bodySide(c.pen, outfit, { phase: opts.phase ?? 0, expr: opts.expr ?? "neutral", mode: opts.mode === "stand" ? "stand" : "march", blink: bl, seed: opts.seed });
    } else {
      bodyFront(c.pen, outfit, {
        phase: opts.phase ?? 0,
        expr: opts.expr ?? "neutral",
        mode: opts.mode ?? "stand",
        blink: bl,
        seed: opts.seed,
        wave: opts.wave,
        prop: opts.prop ?? null,
      });
    }
    c.tex.needsUpdate = true;
    c.mesh.visible = true;
    c.mesh.position.set(pos[0], pos[1], pos[2]);
    const sc = opts.scale ?? 1;
    c.mesh.scale.set(sc, sc, sc);
    c.mesh.lookAt(cam.position.x, pos[1] + 0.85, cam.position.z);

    c.shadow.visible = true;
    c.shadow.position.set(pos[0], pos[1] + 0.03, pos[2]);
    c.shadow.scale.set(sc, 1, sc);
  }

  private drawFx(idx: number, pos: [number, number, number], cam: THREE.Camera, scale: number, fn: (p: Pen) => void) {
    const fx = this.fxCards[idx];
    if (!fx) return;
    const ctx = fx.canvas.getContext("2d")!;
    ctx.clearRect(0, 0, 512, 512);
    fn(fx.pen);
    fx.tex.needsUpdate = true;
    fx.mesh.visible = true;
    fx.mesh.position.set(...pos);
    fx.mesh.scale.set(scale, scale, scale);
    fx.mesh.lookAt(cam.position);
  }

  update(mode: SceneMode, f: number, tau: number, st: TankState, cam: THREE.Camera) {
    for (const c of this.cards) {
      c.mesh.visible = false;
      c.shadow.visible = false;
    }
    for (const fx of this.fxCards) fx.mesh.visible = false;

    const worker: Outfit = { ...townsfolk(2), jacket: "#4f6d8a", hat: "cap", cap: "#c8863c" };
    const engineer: Outfit = { ...PARENT, jacket: "#364458", hat: "cap", cap: "#2c3440" };

    if (mode === "hook" || mode === "burst") {
      // People running down Commercial St ahead of the wave
      const zBase = st.waveZ + 5;
      for (let i = 0; i < 6; i++) {
        const x = -5.5 + i * 2.2;
        const z = zBase + (i % 3) * 3.5;
        this.drawActor(i, [x, 0.02, z], cam, townsfolk(i), {
          expr: "shock",
          mode: "march",
          phase: (tau * 2.2 + i * 0.25) % 1,
          f,
          seed: i + 10,
        });
      }
      if (tau >= BANG_T && tau < BANG_T + 0.8) {
        const u = (tau - BANG_T) / 0.8;
        this.drawFx(0, [0, 7, 13], cam, 5.5, (p) => fxBurst(p, u, "#fff3b0", 12));
        this.drawFx(1, [2, 3, 14], cam, 4.0, (p) => fxSplash(p, u));
      }
    } else if (mode === "harbor") {
      for (let i = 0; i < 5; i++) {
        const x = -6 + i * 3.2;
        const z = 18 + (i % 2) * 5;
        this.drawActor(i, [x, 0.02, z], cam, townsfolk(i), {
          expr: "neutral",
          mode: "stroll",
          phase: (tau * 0.9 + i * 0.3) % 1,
          f,
          seed: i + 1,
        });
      }
    } else if (mode === "leak") {
      this.drawFx(0, [3.8, 3.8, 12.8], cam, 1.4, (p) => fxCreak(p, (tau * 1.5) % 1));
    } else if (mode === "paint") {
      // Worker painting tank wall + 3 kids lining up with buckets
      this.drawActor(0, [4.2, 0.02, 13.8], cam, worker, {
        expr: "whistle",
        mode: "stand",
        wave: Math.sin(tau * 6) * 0.4,
        f,
        seed: 21,
      });
      for (let k = 0; k < 3; k++) {
        const kx = -4.2 + k * 1.6;
        this.drawActor(k + 1, [kx, 0.02, 14.5], cam, KID, {
          expr: k === 1 ? "grin" : "laugh",
          mode: "stand",
          scale: 0.82,
          f,
          seed: 30 + k,
        });
      }
    } else if (mode === "rivets") {
      // Sparks/puffs where rivets pop
      const spots: [number, number, number][] = [
        [2.5, 6.2, 13.3],
        [4.1, 4.8, 12.9],
        [1.2, 7.1, 13.5],
        [3.5, 5.5, 13.1],
        [2.0, 5.0, 13.4],
      ];
      const times = [22.65, 23.15, 23.6, 24.05, 24.35];
      times.forEach((rt, idx) => {
        if (tau >= rt && tau < rt + 0.5) {
          const u = (tau - rt) / 0.5;
          this.drawFx(idx, spots[idx], cam, 1.5, (p) => fxPuff(p, u));
        }
      });
    } else if (mode === "trapped") {
      // People waist-deep in molasses, waving helplessly
      const spots: [number, number, number][] = [
        [-2.2, -0.55, 28],
        [1.8, -0.6, 29.5],
        [0.0, -0.5, 26.5],
        [-3.5, -0.65, 31],
      ];
      spots.forEach((sp, i) => {
        this.drawActor(i, sp, cam, townsfolk(i + 3), {
          expr: i % 2 === 0 ? "nervous" : "shock",
          mode: "stand",
          wave: Math.sin(tau * 5 + i) * 0.6,
          f,
          seed: 40 + i,
        });
      });
    } else if (mode === "soda") {
      // Person shaking soda bottle behind the park table
      this.drawActor(0, [80, 0.05, -76.3], cam, townsfolk(4), {
        expr: st.sodaPop > 0 ? "shock" : "grin",
        mode: "stand",
        wave: st.sodaShake * 2.5,
        f,
        seed: 55,
      });
      if (st.sodaPop > 0 && st.sodaPop < 0.9) {
        this.drawFx(0, [80, 2.35, -74.9], cam, 1.4, (p) => fxBurst(p, st.sodaPop, "#ffffff", 8));
      }
    } else if (mode === "engineer") {
      const hit = st.stampU > 0.85 ? 1 : st.stampU;
      this.drawActor(0, [-80, 0.05, -76.3], cam, engineer, {
        expr: "stern",
        mode: "stand",
        prop: ["hammer", hit],
        f,
        seed: 66,
      });
      if (st.stampU >= 0.9 && tau < 55.2) {
        this.drawFx(0, [-80, 1.5, -74.9], cam, 1.2, (p) => fxPuff(p, (tau - 54.65) / 0.55));
      }
    } else if (mode === "summer") {
      // Happy locals strolling on warm summer street
      for (let i = 0; i < 6; i++) {
        const x = -5 + i * 2.1;
        const z = 25 + (i % 3) * 4.5 + ((tau - 57.1) * 0.8 * (i % 2 === 0 ? 1 : -1));
        this.drawActor(i, [x, 0.02, z], cam, townsfolk(i + 1), {
          expr: "grin",
          mode: "stroll",
          phase: (tau * 0.8 + i * 0.22) % 1,
          f,
          seed: 70 + i,
        });
      }
    }
  }
}
