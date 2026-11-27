// Complete three.js scene for Boston 1919 Molasses Flood:
// Sky dome, harbor water, town, 5-story steel molasses tank, molasses flood wave,
// collapsible house & elevated train bridge, vintage car, soda bottle, and blueprint stamp.
import * as THREE from "three";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, untone } from "./shade";
import { NOINK } from "./ink";
import { buildBostonWorld, boxGeo, lam, tankSteelTex, molassesTex, V } from "./build";
import { CastManager } from "./cast";
import { SHOTS, camAt, tankState, BANG_T } from "./story";

export class World {
  root = new THREE.Group();
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private skyMat: THREE.ShaderMaterial;
  private waterMesh: THREE.Mesh;
  private tankGroup = new THREE.Group();
  private tankShell: THREE.Mesh;
  private tankBrown: THREE.Mesh;
  private tankSplitL: THREE.Mesh;
  private tankSplitR: THREE.Mesh;
  private leakStream: THREE.Mesh;
  private waveMesh: THREE.Mesh;
  private floodPlane: THREE.Mesh;
  private trainBridge = new THREE.Group();
  private vintageCar = new THREE.Group();
  private sodaBottle = new THREE.Group();
  private sodaCap: THREE.Mesh;
  private stampProp = new THREE.Mesh();
  private heroHouse: THREE.Object3D | null = null;
  private cast = new CastManager();

  constructor() {
    buildBostonWorld(this.root);
    this.heroHouse = this.root.getObjectByName("heroHouse") ?? null;

    // Sky shader dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uStops: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] },
        uElevs: { value: [0, 3, 8, 16, 40] },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uStops[5]; uniform float uElevs[5]; varying vec3 vDir;
        void main(){
          float el = degrees(asin(clamp(normalize(vDir).y, -1.0, 1.0)));
          vec3 c = uStops[0];
          for(int i=1;i<5;i++){ c = mix(c, uStops[i], smoothstep(uElevs[i-1], uElevs[i], el)); }
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), this.skyMat);
    sky.layers.set(NOINK);
    this.root.add(sky);

    // Harbor water behind seawall (z < -20)
    const waterMat = new THREE.MeshBasicMaterial({ color: "#1a6a9c" });
    this.waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(400, 220), waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.set(0, -0.45, -130);
    this.waterMesh.layers.set(NOINK);
    this.root.add(this.waterMesh);

    // Lights
    this.sun = new THREE.DirectionalLight("#fff3e0", 2.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 160;
    const d = 45;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.root.add(this.sun, this.sun.target);

    this.hemi = new THREE.HemisphereLight("#dcecff", "#b49a78", 0.55);
    this.root.add(this.hemi);

    // 5-story steel molasses tank at [0, 0, 0] (radius 13.5m, height 15m)
    const mSteel = lam("tankSteel", () => ({ map: tankSteelTex() }));
    const mBrown = lam("tankBrown", () => ({ color: "#6b432b" }));
    this.tankShell = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 15, 32, 1, false), mSteel);
    this.tankShell.position.y = 7.5;
    this.tankShell.castShadow = true;
    this.tankShell.receiveShadow = true;

    this.tankBrown = new THREE.Mesh(new THREE.CylinderGeometry(13.55, 13.55, 15, 32, 1, false), mBrown);
    this.tankBrown.position.y = 7.5;
    this.tankBrown.visible = false;

    this.tankSplitL = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 15, 16, 1, false, 0, Math.PI), mBrown);
    this.tankSplitL.position.y = 7.5;
    this.tankSplitL.visible = false;

    this.tankSplitR = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 13.5, 15, 16, 1, false, Math.PI, Math.PI), mBrown);
    this.tankSplitR.position.y = 7.5;
    this.tankSplitR.visible = false;

    this.tankGroup.add(this.tankShell, this.tankBrown, this.tankSplitL, this.tankSplitR);
    this.root.add(this.tankGroup);

    // Molasses leak stream + 25-ft flood wave + street flood
    const mMol = lam("molasses", () => ({ map: molassesTex(), color: "#5c2e14" }));
    this.leakStream = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 6.0, 10), mMol);
    this.leakStream.position.set(3.8, 3.0, 13.2);
    this.root.add(this.leakStream);

    this.waveMesh = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7.2, 22, 18, 1, false, 0, Math.PI), mMol);
    this.waveMesh.rotation.z = Math.PI / 2;
    this.waveMesh.visible = false;
    this.root.add(this.waveMesh);

    this.floodPlane = new THREE.Mesh(new THREE.PlaneGeometry(24, 105), mMol);
    this.floodPlane.rotation.x = -Math.PI / 2;
    this.floodPlane.position.set(0, 0.05, 50);
    this.floodPlane.visible = false;
    this.root.add(this.floodPlane);

    // Elevated train bridge spanning Commercial St at z = 54, y = 6.2
    const mIron = lam("ironBridge", () => ({ color: "#3d4650" }));
    const deck = new THREE.Mesh(boxGeo(V(-14, 0, -2.5), V(14, 1.2, 2.5)), mIron);
    const pL = new THREE.Mesh(boxGeo(V(-11, -6.2, -1), V(-9.8, 0, 1)), mIron);
    const pR = new THREE.Mesh(boxGeo(V(9.8, -6.2, -1), V(11, 0, 1)), mIron);
    this.trainBridge.add(deck, pL, pR);
    this.trainBridge.position.set(0, 6.2, 54);
    this.root.add(this.trainBridge);

    // Vintage 1919 car for Shot 1 hook
    const mCar = lam("vintageCar", () => ({ color: "#2b3848" }));
    const mWheel = lam("wheel", () => ({ color: "#1d1e22" }));
    const body = new THREE.Mesh(boxGeo(V(-1.1, 0.35, -2.1), V(1.1, 1.45, 2.1)), mCar);
    const roof = new THREE.Mesh(boxGeo(V(-1.0, 1.45, -1.2), V(1.0, 2.1, 1.0)), mCar);
    this.vintageCar.add(body, roof);
    for (const wx of [-1.15, 1.15]) for (const wz of [-1.3, 1.3]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.25, 12), mWheel);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.4, wz);
      this.vintageCar.add(w);
    }
    this.root.add(this.vintageCar);

    // Soda bottle on park table [80, 1.36, -74.9] for Shot 9
    const mSoda = lam("soda", () => ({ color: "#3aa876" }));
    const mCap = lam("sodaCap", () => ({ color: "#d94e34" }));
    const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.72, 16), mSoda);
    bBody.position.y = 0.36;
    const bNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.26, 16), mSoda);
    bNeck.position.y = 0.85;
    this.sodaCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 12), mCap);
    this.sodaCap.position.y = 1.02;
    this.sodaBottle.add(bBody, bNeck, this.sodaCap);
    this.sodaBottle.position.set(80, 1.36, -74.9);
    this.root.add(this.sodaBottle);

    // Engineer red stamp on desk [-80, 1.42, -74.9]
    const mStamp = lam("stamp", () => ({ color: "#b83a2d" }));
    this.stampProp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.35, 14), mStamp);
    this.stampProp.position.set(-80, 1.65, -74.9);
    this.root.add(this.stampProp);

    this.root.add(this.cast.group);
  }

  private applyLight(preset: LightPreset, lightKey: "day" | "golden", cam: THREE.PerspectiveCamera, scene: THREE.Scene, sunAz?: number, sunEl?: number) {
    const lk = LOOK[lightKey];
    const az = ((sunAz ?? preset.az) * Math.PI) / 180;
    const el = ((sunEl ?? preset.el) * Math.PI) / 180;
    const fw = new THREE.Vector3();
    cam.getWorldDirection(fw);
    fw.y = 0;
    if (fw.lengthSq() < 1e-5) fw.set(0, 0, -1);
    fw.normalize();
    const rt = fw.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
    const dir = fw.clone().multiplyScalar(Math.cos(az)).addScaledVector(rt, Math.sin(az)).multiplyScalar(Math.cos(el)).add(new THREE.Vector3(0, Math.sin(el), 0));

    this.sun.position.copy(cam.position).addScaledVector(dir, 60);
    this.sun.target.position.copy(cam.position).addScaledVector(fw, 15);
    this.sun.color.set(preset.sunCol);
    this.sun.intensity = preset.sunI;
    this.sun.shadow.bias = preset.bias;
    this.sun.shadow.normalBias = preset.normalBias;

    this.hemi.color.set(preset.sky);
    this.hemi.groundColor.set(preset.ground);
    this.hemi.intensity = preset.hemiI;

    TONE.uLitCol.value.set(...preset.lit);
    TONE.uShadeCol.value.set(...preset.shade);
    TONE.uShadeLift.value.set(...preset.lift);
    TONE.uLambert.value = preset.lambert;
    TONE.uSideK.value = preset.sideK;
    TONE.uTerm.value = preset.term;
    TONE.uBounce.value.set(...lk.bounce);
    TONE.uSat.value = lk.sat;

    CHAR.uCharTint.value.set(...preset.charTint);
    CHAR.uCharShade.value = preset.charShade;
    CHAR.uGrad.value = preset.charGrad;
    CHAR.uBodyGrad.value = preset.bodyGrad;
    CHAR.uSideTint.value.set(...preset.sideTint);

    const stops = this.skyMat.uniforms.uStops.value as THREE.Color[];
    lk.sky.c.forEach((hex, i) => untone(hex, stops[i]));
    this.skyMat.uniforms.uElevs.value = lk.sky.e;
    (this.waterMesh.material as THREE.MeshBasicMaterial).color.copy(untone(lk.water.mid));

    const fogCol = untone(preset.fog);
    scene.fog = new THREE.Fog(fogCol, preset.fogNear, preset.fogFar);
  }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const s = SHOTS[id - 1];
    const t = f / 30;
    const tau = s.tau(t);
    const st = tankState(id, t);

    const c = camAt(id, f);
    cam.position.set(...c.pos);
    cam.lookAt(...c.look);
    cam.fov = c.fov;
    cam.rotation.z += c.roll;
    cam.updateProjectionMatrix();

    this.applyLight(LIGHTS[s.light], s.light, cam, scene, s.sunAz, s.sunEl);

    // Tank posing
    const split = st.burst > 0.01;
    this.tankShell.visible = !split && st.paintU < 0.9;
    this.tankBrown.visible = !split && st.paintU >= 0.1;
    this.tankShell.scale.set(1 + st.bulge, 1, 1 + st.bulge);
    this.tankBrown.scale.set(1 + st.bulge, 1 - (1 - st.paintU) * 0.01, 1 + st.bulge);

    this.tankSplitL.visible = split;
    this.tankSplitR.visible = split;
    this.tankSplitL.position.x = -st.burst * 6.5;
    this.tankSplitL.rotation.z = st.burst * 0.45;
    this.tankSplitR.position.x = st.burst * 6.5;
    this.tankSplitR.rotation.z = -st.burst * 0.45;

    this.leakStream.visible = !split && (s.mode === "leak" || s.mode === "paint");

    // Wave & flood
    this.waveMesh.visible = s.mode === "hook" || s.mode === "burst" || s.mode === "wreck";
    this.waveMesh.position.set(0, 0, st.waveZ);
    const ws = Math.max(0.2, st.waveH / 6.5);
    this.waveMesh.scale.set(ws, 1, ws);

    this.floodPlane.visible = st.floodDepth > 0;
    this.floodPlane.position.y = st.floodDepth > 0.95 ? 1.05 : 0.35;

    // Wreckage in Shot 7+
    const wu = s.mode === "wreck" ? st.wreckU : s.mode === "trapped" ? 1 : 0;
    if (this.heroHouse) {
      this.heroHouse.rotation.z = -wu * 0.38;
      this.heroHouse.position.y = 0.2 - wu * 1.4;
    }
    this.trainBridge.rotation.x = wu * 0.32;
    this.trainBridge.position.y = 6.2 - wu * 4.2;

    // Vintage car in Shot 1 hook
    this.vintageCar.visible = s.mode === "hook";
    this.vintageCar.position.set(0, 0.05, 31 + t * 7.2);

    // Soda bottle in Shot 9
    this.sodaBottle.visible = s.mode === "soda";
    this.sodaBottle.rotation.z = st.sodaShake;
    this.sodaCap.position.y = 1.02 + st.sodaPop * 4.5;
    this.sodaCap.position.x = st.sodaPop * 0.6;

    // Engineer stamp in Shot 11
    this.stampProp.visible = s.mode === "engineer";
    this.stampProp.position.y = 1.95 - st.stampU * 0.45;

    this.cast.update(s.mode, f, tau, st, cam);
    return new THREE.Vector3(...c.look);
  }
}
