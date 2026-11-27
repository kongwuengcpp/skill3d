// Timeline of "The Syrup Wave That Wrecked Boston" (1919 Great Molasses Flood):
// 12 shots timed to voice/words.json (TOTAL = 1875 frames = 62.50 s @ 30 fps).
export const FPS = 30;
export const TOTAL = 1875;
export type V3 = [number, number, number];
export type Light = "day" | "golden";
export type SceneMode =
  | "hook"
  | "harbor"
  | "leak"
  | "paint"
  | "rivets"
  | "burst"
  | "wreck"
  | "trapped"
  | "soda"
  | "pressure"
  | "engineer"
  | "summer";

export type ShotDef = {
  id: number;
  a: number;
  b: number;
  light: Light;
  mode: SceneMode;
  tau: (t: number) => number;
  sunAz?: number;
  sunEl?: number;
};

export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 120, light: "day", mode: "hook", tau: (t) => 27.5 + t, sunAz: 70 },
  { id: 2, a: 120, b: 308, light: "day", mode: "harbor", tau: (t) => t, sunAz: 115 },
  { id: 3, a: 308, b: 398, light: "day", mode: "leak", tau: (t) => t },
  { id: 4, a: 398, b: 592, light: "day", mode: "paint", tau: (t) => t },
  { id: 5, a: 592, b: 742, light: "day", mode: "rivets", tau: (t) => t },
  { id: 6, a: 742, b: 942, light: "day", mode: "burst", tau: (t) => t },
  { id: 7, a: 942, b: 1048, light: "day", mode: "wreck", tau: (t) => t },
  { id: 8, a: 1048, b: 1236, light: "day", mode: "trapped", tau: (t) => t },
  { id: 9, a: 1236, b: 1378, light: "golden", mode: "soda", tau: (t) => t, sunAz: -20, sunEl: 14 },
  { id: 10, a: 1378, b: 1525, light: "golden", mode: "pressure", tau: (t) => t, sunAz: -45, sunEl: 12 },
  { id: 11, a: 1525, b: 1713, light: "day", mode: "engineer", tau: (t) => t, sunAz: 65 },
  { id: 12, a: 1713, b: TOTAL, light: "day", mode: "summer", tau: (t) => t, sunAz: 110 },
];

export const XFADE: Record<number, number> = { 9: 8, 11: 8, 12: 8 };
export const FLASH_AT = 120;

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => {
  const u = clamp01(x);
  return u * u * (3 - 2 * u);
};
export const glide = (u: number) => {
  const x = clamp01(u);
  return x * x * x * (x * (6 * x - 15) + 10);
};

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];

export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) {
      return [
        { id: s.id - 1, alpha: 1 },
        { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) },
      ];
    }
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- story physics ----------------
export const BANG_T = 25.17; // frame ~755
export const WAVE_T0 = 25.35;
export const WAVE_T1 = 34.8;

export type TankState = {
  bulge: number; // tank wall vibration/bulge
  paintU: number; // 0..1 brown paint coverage
  rivetsPopped: number; // 0..5
  burst: number; // 0..1 split open
  waveZ: number; // z front of molasses wave moving down Commercial St (+z)
  waveH: number; // wave height (m)
  wreckU: number; // 0..1 houses & el-train collapse
  floodDepth: number; // 0..1.4m street flood level
  sodaShake: number; // -1..1
  sodaPop: number; // 0..1 cap fly off
  stampU: number; // 0..1 engineer stamp down
};

export function tankState(id: number, t: number): TankState {
  const s = SHOTS[id - 1];
  const tau = s.tau(t);
  const bulge =
    tau < BANG_T
      ? (tau >= 11.5 && tau <= 13.5 ? 0.04 * Math.sin(tau * 18) : 0) +
        (tau >= 22.0 ? 0.08 * clamp01((tau - 22.0) / 3.0) * Math.sin(tau * 28) : 0)
      : 0;
  const paintU = clamp01((tau - 14.2) / 3.2);
  const rivetsPopped = [22.65, 23.15, 23.6, 24.05, 24.35].filter((rt) => tau >= rt).length;
  const burst = clamp01((tau - BANG_T) / 0.45);
  const waveU = clamp01((tau - WAVE_T0) / 6.5);
  const waveZ = 10 + waveU * 68; // tank at z=0, rushes down +z street
  const waveH = tau < BANG_T ? 0 : Math.max(1.2, 7.6 * (1 - 0.65 * waveU));
  const wreckU = clamp01((tau - 31.6) / 2.6);
  const floodDepth = id >= 8 && id !== 9 && id !== 10 && id !== 12 ? 1.15 : tau >= BANG_T + 0.5 ? 0.9 : 0;
  const sodaShake = id === 9 && tau >= 43.2 && tau < 45.0 ? Math.sin(tau * 42) * 0.14 : 0;
  const sodaPop = id === 9 ? clamp01((tau - 45.05) / 0.6) : 0;
  const stampU = id === 11 ? clamp01((tau - 54.45) / 0.25) : 0;

  return {
    bulge,
    paintU,
    rivetsPopped,
    burst,
    waveZ,
    waveH,
    wreckU,
    floodDepth,
    sodaShake,
    sodaPop,
    stampU,
  };
}

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };

const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3,
  look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k,
  roll: a.roll + (b.roll - a.roll) * k,
});
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const push = (f: number, f0: number, rate = 0.0022) => 1 - Math.min(0.22, Math.max(0, f - f0) * rate);
const dolly = (pos: V3, look: V3, k: number): V3 => [
  look[0] + (pos[0] - look[0]) * k,
  look[1] + (pos[1] - look[1]) * k,
  look[2] + (pos[2] - look[2]) * k,
];

// Impact flip-shakes (7 frames decaying)
const KICKS: { f: number; amp: number }[] = [
  { f: 680, amp: 0.25 },
  { f: 695, amp: 0.28 },
  { f: 710, amp: 0.32 },
  { f: 725, amp: 0.35 },
  { f: 755, amp: 1.15 }, // tank burst
  { f: 956, amp: 0.55 }, // houses snap
  { f: 1012, amp: 0.65 }, // train bridge crumples
  { f: 1352, amp: 0.35 }, // soda cap pop
  { f: 1640, amp: 0.45 }, // engineer stamp
];

const kickOf = (f: number): [number, number] => {
  let dx = 0;
  let dy = 0;
  for (const k of KICKS) {
    const d = f - k.f;
    if (d >= 0 && d < 7) {
      const s = (d % 2 === 0 ? 1 : -1) * k.amp * (1 - d / 7);
      dx += s * 0.4;
      dy += s;
    }
  }
  return [dx, dy];
};

const CAMS: Record<number, Key[]> = {
  // 1: Hook — molasses wave chasing car down Commercial St
  1: [
    {
      f: 0,
      s: (f) => {
        const z = 25 + (f / 30) * 6.5;
        return { pos: [7.5, 4.2, z + 15], look: [0, 3.0, z - 2], fov: 44, roll: 0.075 };
      },
    },
  ],
  // 2: Harbor wide — 5-story steel tank by the water
  2: [
    {
      f: 120,
      s: (f) => {
        const k = push(f, 120, 0.0018);
        return { pos: dolly([28, 13, 38], [0, 7.5, 0], k), look: [0, 7.5, 0], fov: 38 };
      },
    },
  ],
  // 3: Tank leaks & groans — close-up on tank wall seam
  3: [
    {
      f: 308,
      s: (f) => {
        const k = push(f, 308, 0.0025);
        return { pos: dolly([11, 4.5, 16.5], [4, 4.0, 12.5], k), look: [4, 4.0, 12.5], fov: 34 };
      },
    },
  ],
  // 4: Paint brown & kids with buckets
  4: [
    {
      f: 398,
      s: (f) => {
        const k = push(f, 398, 0.0016);
        return { pos: dolly([10, 4.0, 21], [2, 3.0, 13], k), look: [2, 3.0, 13], fov: 38 };
      },
    },
    {
      f: 505,
      dur: 24,
      s: (f) => {
        const k = push(f, 505, 0.0024);
        return { pos: dolly([-7.5, 2.2, 20.5], [-2.5, 1.3, 14.5], k), look: [-2.5, 1.3, 14.5], fov: 35 };
      },
    },
  ],
  // 5: Warm afternoon & rivets popping
  5: [
    {
      f: 592,
      s: (f) => {
        const k = push(f, 592, 0.0026);
        return { pos: dolly([8.5, 6.2, 18.5], [2.5, 6.0, 12.8], k), look: [2.5, 6.0, 12.8], fov: 34, roll: -0.05 };
      },
    },
  ],
  // 6: Big bang & 25-ft wave rushing down street
  6: [
    {
      f: 742,
      s: (f) => {
        const k = push(f, 742, 0.002);
        return { pos: dolly([18, 9, 26], [0, 6.5, 8], k), look: [0, 6.5, 8], fov: 42, roll: 0.07 };
      },
    },
    {
      f: 810,
      dur: 28,
      s: (f) => {
        const z = 20 + ((f - 810) / 30) * 8.0;
        return { pos: [9, 5.5, z + 18], look: [0, 3.2, z], fov: 44, roll: -0.06 };
      },
    },
  ],
  // 7: Houses snap & train bridge crumples
  7: [
    {
      f: 942,
      s: (f) => {
        const k = push(f, 942, 0.0022);
        return { pos: dolly([-15, 7.5, 58], [-6, 4.5, 44], k), look: [-6, 4.5, 44], fov: 40, roll: 0.07 };
      },
    },
    {
      f: 995,
      dur: 20,
      s: (f) => {
        const k = push(f, 995, 0.0025);
        return { pos: dolly([16, 8.5, 68], [0, 6.5, 54], k), look: [0, 6.5, 54], fov: 40, roll: -0.07 };
      },
    },
  ],
  // 8: Thick glue trapping everyone
  8: [
    {
      f: 1048,
      s: (f) => {
        const k = push(f, 1048, 0.002);
        return { pos: dolly([6.5, 3.6, 38], [0, 1.9, 28], k), look: [0, 1.9, 28], fov: 36 };
      },
    },
  ],
  // 9: Golden analogy — shaken soda bottle in the park
  9: [
    {
      f: 1236,
      s: (f) => {
        const k = push(f, 1236, 0.0022);
        return { pos: dolly([82.8, 3.2, -71.2], [80, 2.3, -75], k), look: [80, 2.3, -75], fov: 32 };
      },
    },
  ],
  // 10: Golden analogy — liquid weight pushing brittle steel
  10: [
    {
      f: 1378,
      s: (f) => {
        const k = push(f, 1378, 0.0022);
        return { pos: dolly([19, 11.5, 22], [0, 7.5, 0], k), look: [0, 7.5, 0], fov: 38 };
      },
    },
  ],
  // 11: Consequence — engineer signs & stamps blueprint
  11: [
    {
      f: 1525,
      s: (f) => {
        const k = push(f, 1525, 0.0022);
        return { pos: dolly([-76.8, 3.4, -71.5], [-80, 2.2, -75], k), look: [-80, 2.2, -75], fov: 32 };
      },
    },
  ],
  // 12: Callback twist — hot summer Boston street
  12: [
    {
      f: 1713,
      s: (f) => {
        const k = push(f, 1713, 0.002);
        return { pos: dolly([9.5, 3.2, 46], [0, 2.2, 30], k), look: [0, 2.2, 30], fov: 38 };
      },
    },
  ],
};

export function camAt(id: number, f: number): Cam {
  const keys = CAMS[id] ?? CAMS[1];
  const c = run(keys, f);
  const [kx, ky] = kickOf(f);
  return {
    ...c,
    pos: [c.pos[0] + kx, c.pos[1] + ky, c.pos[2]],
    look: [c.look[0] + kx * 0.3, c.look[1] + ky * 0.3, c.look[2]],
  };
}

export function dofAt(f: number): { cInf: number; focus?: (f: number) => V3 } {
  const id = shotAt(f).id;
  if (id === 3) return { cInf: 14 };
  if (id === 4) return { cInf: 11 };
  if (id === 5) return { cInf: 13 };
  if (id === 8) return { cInf: 11 };
  if (id === 9) return { cInf: 14 };
  if (id === 11) return { cInf: 13 };
  return { cInf: 0 };
}
