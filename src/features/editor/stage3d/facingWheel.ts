import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { DEG } from "@/model/stage3d";
import type { Point, XY } from "@/model/types";
import { FLAT, type StageMesh } from "./stageMesh";

type Junk = { dispose: () => void }[];
const clear = (junk: Junk) => junk.forEach((d) => d.dispose());

/** 반지름 r 인 원 · 45° 마다 점 · 손잡이 · 가운데에서 손잡이까지의 선 */
function makeWheel(r: number) {
  const group = new THREE.Group();
  const junk: Junk = [];
  const white = (opacity: number) => ({ color: 0xffffff, transparent: true, opacity, depthTest: false });
  const flat = (g: THREE.BufferGeometry, opacity: number) => {
    const mat = new THREE.MeshBasicMaterial(white(opacity));
    const mesh = new THREE.Mesh(g, mat);
    junk.push(g, mat);
    group.add(mesh);
    return mesh;
  };
  flat(new THREE.RingGeometry(r - 0.03, r + 0.03, 64).applyMatrix4(FLAT), 0.85);
  const ticks = Array.from({ length: 8 }, (_, k) => {
    const a = (k * Math.PI) / 4;
    return new THREE.CircleGeometry(0.06, 16).applyMatrix4(FLAT).translate(Math.sin(a) * r, 0.001, Math.cos(a) * r);
  });
  flat(mergeGeometries(ticks), 0.6);
  clear(ticks);
  // 손잡이와 선은 0° 에 그려 두고 돌린다
  const knob = flat(new THREE.CircleGeometry(0.17, 24).applyMatrix4(FLAT).translate(0, 0.002, r), 1);
  const spokeGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.002, 0), new THREE.Vector3(0, 0.002, r)]);
  const spokeMat = new THREE.LineBasicMaterial(white(0.6));
  junk.push(spokeGeo, spokeMat);
  const spoke = new THREE.Line(spokeGeo, spokeMat);
  group.add(spoke);
  group.traverse((o) => {
    o.renderOrder = 20;
  });
  return { group, r, knob, spoke, junk };
}

/** 원을 잡는 동안 가운데에서 손가락 자리까지 잇는 선 + 점 */
function makePull() {
  const mat = new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false });
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const dotGeo = new THREE.RingGeometry(0.09, 0.15, 24).applyMatrix4(FLAT);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false });
  const line = new THREE.Line(geo, mat);
  const dot = new THREE.Mesh(dotGeo, dotMat);
  line.frustumCulled = false;
  line.renderOrder = 21;
  dot.renderOrder = 21;
  return { line, dot, junk: [mat, geo, dotGeo, dotMat] as Junk };
}

/** 방향 정하는 원: 고른 사람들 가운데에 놓고, 손잡이를 돌려 8방향 */
export class FacingWheel {
  /** 원의 가운데 (저장 좌표) · 반지름 · 높이. 없으면 null */
  spot: { c: XY; r: number; y: number } | null = null;
  private wheel: ReturnType<typeof makeWheel> | null = null;
  private pull: ReturnType<typeof makePull> | null = null;

  constructor(private scene: THREE.Scene) {}

  /** pts: 고른 사람들의 자리 · facing: 지금 방향 (제각각이면 null) */
  set(pts: Point[], facing: number | null, { cx, cz, heightAt }: StageMesh) {
    const c = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
    const r = Math.max(0.9, ...pts.map((p) => Math.hypot(p.x - c.x, p.y - c.y) + 0.6));
    const y = Math.max(...pts.map((p) => heightAt(p.x, p.y))) + 0.03;
    // 크기가 그대로면 도형은 두고 자리만 옮긴다
    if (!this.wheel || Math.abs(this.wheel.r - r) > 1e-4) {
      this.clear();
      this.wheel = makeWheel(r);
      this.scene.add(this.wheel.group);
    }
    const { group, knob, spoke } = this.wheel;
    group.position.set(c.x - cx, y, c.y - cz);
    knob.rotation.y = (facing ?? 0) * DEG;
    spoke.rotation.y = knob.rotation.y;
    (knob.material as THREE.MeshBasicMaterial).opacity = facing == null ? 0.5 : 1;
    this.spot = { c, r, y };
  }

  clear() {
    this.spot = null;
    if (!this.wheel) return;
    this.scene.remove(this.wheel.group);
    clear(this.wheel.junk);
    this.wheel = null;
  }

  /** 손가락 자리(저장 좌표)까지 잇는다 */
  pullTo(p: XY, { cx, cz }: StageMesh) {
    if (!this.spot) {
      this.letGo();
      return;
    }
    if (!this.pull) {
      this.pull = makePull();
      this.scene.add(this.pull.line, this.pull.dot);
    }
    const { c, y: top } = this.spot;
    const y = top + 0.004;
    const { line, dot } = this.pull;
    const { position } = line.geometry.attributes;
    position.setXYZ(0, c.x - cx, y, c.y - cz);
    position.setXYZ(1, p.x - cx, y, p.y - cz);
    position.needsUpdate = true;
    dot.position.set(p.x - cx, y, p.y - cz);
  }

  letGo() {
    if (!this.pull) return;
    this.scene.remove(this.pull.line, this.pull.dot);
    clear(this.pull.junk);
    this.pull = null;
  }

  dispose() {
    this.letGo();
    this.clear();
  }
}
