import * as THREE from "three";
import type { CurveBend, Point, XY } from "@/model/types";
import type { CurveWhich } from "../stage/types";
import { FLAT } from "./stageMesh";

export type Handle = {
  which: CurveWhich;
  id: string;
  slot: 0 | 1;
  bend: CurveBend | null;
  a: Point;
  b: Point;
  /** 손잡이 자리 (저장 좌표) */
  at: XY;
  color: string;
};

/** 손잡이가 떠 있는 높이 · 이보다 가까이 누르면 잡힌다 (m) */
export const HANDLE_Y = 0.035;
const HIT = 0.26;
/** 자리를 이만큼씩 마련한다 */
const ROOM = 16;

/** 이동 경로를 휘는 손잡이 점들: 색 점 + 흰 테두리 */
export class BendHandles {
  private list: Handle[] = [];
  private dots: THREE.InstancedMesh | null = null;
  private edges: THREE.InstancedMesh | null = null;

  constructor(private scene: THREE.Scene) {}

  /** cx · cz: 무대 가운데 (저장 좌표) */
  set(list: Handle[], cx: number, cz: number) {
    this.list = list;
    if (list.length > (this.dots?.instanceMatrix.count ?? 0)) this.makeRoom(Math.ceil(list.length / ROOM) * ROOM);
    if (!this.dots || !this.edges) return;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    list.forEach((h, i) => {
      m.makeTranslation(h.at.x - cx, HANDLE_Y, h.at.y - cz);
      this.dots!.setMatrixAt(i, m);
      this.edges!.setMatrixAt(i, m);
      this.dots!.setColorAt(i, c.set(h.color));
    });
    for (const mesh of [this.dots, this.edges]) {
      mesh.count = list.length;
      mesh.visible = list.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
  }

  private makeRoom(cap: number) {
    this.dispose();
    const make = (g: THREE.BufferGeometry, order: number) => {
      g.applyMatrix4(FLAT);
      const look = { color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false };
      const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(look), cap);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.scene.add(mesh);
      return mesh;
    };
    this.dots = make(new THREE.CircleGeometry(0.09, 20), 15);
    this.edges = make(new THREE.RingGeometry(0.09, 0.125, 24), 16);
  }

  get empty() {
    return this.list.length === 0;
  }

  /** 누른 바닥 자리(저장 좌표)에서 가장 가까운 손잡이 */
  near(at: XY): Handle | null {
    let best: Handle | null = null;
    let far = HIT;
    for (const h of this.list) {
      const dist = Math.hypot(h.at.x - at.x, h.at.y - at.y);
      if (dist <= far) {
        far = dist;
        best = h;
      }
    }
    return best;
  }

  dispose() {
    for (const mesh of [this.dots, this.edges]) {
      if (!mesh) continue;
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
    this.dots = null;
    this.edges = null;
  }
}
