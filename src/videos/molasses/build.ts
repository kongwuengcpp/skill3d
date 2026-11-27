// Procedural 3D world builder for Boston 1919: cobbled Commercial Street, brick harbor townhouses,
// elevated steel railway bridge, vintage 1919 car, giant 5-story molasses tank, park soda table,
// and engineer's blueprint desk. All materials use twoTone() so they share the exact stylised lighting.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng, ctex, rep, facadeHD, roofHD, stoneHD, cobbleHD, grassHD, planksHD, beamHD } from "./paint";
import { twoTone } from "./shade";

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const mats = new Map<string, THREE.Material>();
export const lam = (key: string, make: () => THREE.MeshLambertMaterialParameters) => {
  let m = mats.get(key) as THREE.MeshLambertMaterial | undefined;
  if (!m) {
    m = twoTone(new THREE.MeshLambertMaterial(make()));
    mats.set(key, m);
  }
  return m;
};

export const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, u1 = 1, v1 = 1, u0 = 0, v0 = 0) => {
  const g = new THREE.BufferGeometry();
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 2, 3, 4, 5].flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], 2));
  return g;
};

export const boxGeo = (min: THREE.Vector3, max: THREE.Vector3, tile = 0) => {
  const [x0, y0, z0] = [min.x, min.y, min.z];
  const [x1, y1, z1] = [max.x, max.y, max.z];
  const t = (a: number) => (tile ? a / tile : 1);
  const w = x1 - x0;
  const h = y1 - y0;
  const d = z1 - z0;
  return mergeGeometries([
    quad(V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1), t(w), t(h)),
    quad(V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0), t(w), t(h)),
    quad(V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0), t(d), t(h)),
    quad(V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), t(d), t(h)),
    quad(V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0), t(w), t(d)),
  ]);
};

export class Batch {
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(m: THREE.Material, g: THREE.BufferGeometry) {
    let list = this.buckets.get(m);
    if (!list) this.buckets.set(m, (list = []));
    list.push(g);
  }
  build(parent: THREE.Object3D) {
    for (const [m, gs] of this.buckets) {
      const merged = mergeGeometries(gs, false);
      const mesh = new THREE.Mesh(merged, m);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }
}

export const tankSteelTex = () =>
  ctex("tankSteel", 1024, 1024, (g, r) => {
    g.fillStyle = "#5b6470";
    g.fillRect(0, 0, 1024, 1024);
    for (let y = 0; y < 1024; y += 128) {
      g.fillStyle = r() > 0.5 ? "#545d68" : "#626c78";
      g.fillRect(0, y, 1024, 124);
      g.fillStyle = "#2b3036";
      g.fillRect(0, y + 124, 1024, 4);
      for (let x = 16; x < 1024; x += 32) {
        g.fillStyle = "#3a4048";
        g.beginPath();
        g.arc(x, y + 114, 4, 0, Math.PI * 2);
        g.fill();
      }
    }
  });

export const molassesTex = () =>
  ctex("molassesTex", 512, 512, (g, r) => {
    g.fillStyle = "#4b2511";
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = r() > 0.5 ? "rgba(110, 56, 22, 0.35)" : "rgba(45, 20, 8, 0.35)";
      g.beginPath();
      g.ellipse(r() * 512, r() * 512, 30 + r() * 80, 10 + r() * 25, r() * 0.4, 0, Math.PI * 2);
      g.fill();
    }
  });

export function buildBostonWorld(root: THREE.Group) {
  const b = new Batch();
  const mCobble = lam("cobble", () => ({ map: rep(cobbleHD(), 16, 40) }));
  const mGrass = lam("grass", () => ({ map: rep(grassHD(), 24, 24) }));
  const mStone = lam("stone", () => ({ map: rep(stoneHD(), 8, 2) }));
  const mPlanks = lam("planks", () => ({ map: rep(planksHD(), 6, 6) }));
  const mBeam = lam("beam", () => ({ map: beamHD() }));

  // Ground: Commercial St (-20..20 x, -20..110 z), harbor quay on z < -18, grass park around [80, 0, -75]
  b.add(mCobble, boxGeo(V(-24, -0.5, -20), V(24, 0, 115), 4));
  b.add(mStone, boxGeo(V(-40, -1.2, -24), V(40, 0.15, -18), 4)); // harbor seawall
  b.add(mGrass, boxGeo(V(-140, -0.6, -140), V(140, -0.05, 140), 8));

  // Sidewalks
  b.add(mStone, boxGeo(V(-24, 0, -18), V(-10, 0.2, 115), 3));
  b.add(mStone, boxGeo(V(10, 0, -18), V(24, 0.2, 115), 3));

  // Row of Boston brick & timber houses along both sides of Commercial St
  const r = rng(1919);
  const palettes = [
    { wall: "#b8634c", shutter: "#354b5e", roof: "#585358" },
    { wall: "#d49a6a", shutter: "#3f5a46", roof: "#61473c" },
    { wall: "#c98b5b", shutter: "#2f3d4c", roof: "#4f525a" },
    { wall: "#e2c8a4", shutter: "#5e3d35", roof: "#5a4d47" },
  ];

  const housesGroup = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const z = 18 + i * 16;
    for (const side of [-1, 1]) {
      // Leave z=38..52 on left side as breakable hero house in Shot 7
      const isHero = side === -1 && i === 1;
      const p = palettes[(i + (side > 0 ? 1 : 0)) % palettes.length];
      const w = 10;
      const h = 7.5 + (i % 2) * 1.4;
      const d = 11;
      const x0 = side < 0 ? -22 : 12;
      const x1 = x0 + w;
      const fac = lam(`fac_${i}_${side}`, () => ({ map: facadeHD(`f_${i}_${side}`, w, h, { wall: p.wall, shutter: p.shutter, door: true }) }));
      const rf = lam(`roof_${p.roof}`, () => ({ map: rep(roofHD(p.roof), 3, 3) }));
      if (isHero) {
        const hg = new THREE.Group();
        hg.name = "heroHouse";
        hg.position.set(x0 + w / 2, 0.2, z + d / 2);
        const hb = new Batch();
        hb.add(fac, boxGeo(V(-w / 2, 0, -d / 2), V(w / 2, h, d / 2)));
        hb.add(rf, boxGeo(V(-w / 2 - 0.3, h, -d / 2 - 0.3), V(w / 2 + 0.3, h + 1.4, d / 2 + 0.3)));
        hb.build(hg);
        housesGroup.add(hg);
      } else {
        b.add(fac, boxGeo(V(x0, 0.2, z), V(x1, 0.2 + h, z + d)));
        b.add(rf, boxGeo(V(x0 - 0.3, 0.2 + h, z - 0.3), V(x1 + 0.3, 1.5 + h, z + d + 0.3)));
      }
    }
  }
  root.add(housesGroup);

  // Stylized low-poly trees (no external GLB needed)
  const mLeaf = lam("leaf", () => ({ color: "#579e47" }));
  const mTrunk = lam("trunk", () => ({ color: "#784f32" }));
  const treeSpots: [number, number][] = [
    [68, -82], [75, -88], [90, -82], [92, -68], [66, -68],
    [-12, 10], [12, 10], [-11, 78], [11, 78],
  ];
  for (const [tx, tz] of treeSpots) {
    const h = 3.2 + r() * 1.6;
    b.add(mTrunk, boxGeo(V(tx - 0.3, 0, tz - 0.3), V(tx + 0.3, h, tz + 0.3)));
    b.add(mLeaf, boxGeo(V(tx - 1.7, h - 0.4, tz - 1.7), V(tx + 1.7, h + 2.8, tz + 1.7)));
  }

  // Park wooden table & bench at [80, 0, -75] for Shot 9 (soda bottle analogy)
  b.add(mPlanks, boxGeo(V(78.2, 1.1, -76.2), V(81.8, 1.35, -73.8)));
  for (const lx of [78.4, 81.4]) for (const lz of [-76.0, -74.0]) {
    b.add(mBeam, boxGeo(V(lx, 0, lz), V(lx + 0.2, 1.1, lz + 0.2)));
  }

  // Engineer desk at [-80, 0, -75] for Shot 11
  b.add(mPlanks, boxGeo(V(-82.5, 1.1, -76.5), V(-77.5, 1.35, -73.5)));
  const mPaper = lam("blueprint", () => ({ color: "#dce9f8" }));
  b.add(mPaper, boxGeo(V(-81.2, 1.36, -75.8), V(-78.8, 1.4, -74.2)));

  b.build(root);
}
