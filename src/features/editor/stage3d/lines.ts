import * as THREE from "three";
import { PATH_POINTS } from "@/model/stage3d";

type Path = { pts: { x: number; y: number; z: number }[]; color: string };

/** 이동 경로 여러 개를 한 번에 그리는 묶음 (꼭짓점마다 색) */
export class Lines {
  mesh: THREE.LineSegments;
  private cap = 0;
  constructor(private mat: THREE.LineBasicMaterial | THREE.LineDashedMaterial) {
    this.mesh = new THREE.LineSegments(new THREE.BufferGeometry(), mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  set(paths: Path[]) {
    this.mesh.visible = paths.length > 0;
    if (paths.length === 0) return;
    const per = (PATH_POINTS - 1) * 2;
    if (paths.length > this.cap) {
      this.cap = Math.ceil(paths.length / 8) * 8;
      this.mesh.geometry.dispose();
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.cap * per * 3), 3));
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.cap * per * 3), 3));
      g.setAttribute("lineDistance", new THREE.BufferAttribute(new Float32Array(this.cap * per), 1));
      this.mesh.geometry = g;
    }
    const { position, color, lineDistance } = this.mesh.geometry.attributes;
    const c = new THREE.Color();
    let v = 0;
    for (const { pts, color: hex } of paths) {
      c.set(hex);
      let run = 0;
      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i];
        const b = pts[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        position.setXYZ(v, a.x, a.y, a.z);
        position.setXYZ(v + 1, b.x, b.y, b.z);
        lineDistance.setX(v, run);
        lineDistance.setX(v + 1, run + len);
        color.setXYZ(v, c.r, c.g, c.b);
        color.setXYZ(v + 1, c.r, c.g, c.b);
        run += len;
        v += 2;
      }
    }
    for (const a of [position, color, lineDistance]) a.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, v);
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
