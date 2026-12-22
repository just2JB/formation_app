import * as THREE from "three";
import { SHIN, THIGH, darkInk, poseFor } from "@/model/stage3d";

/**
 * 사람 모양 (웹 figure3d.js 와 같은 도형 · 관절 · 자세). 앞(보는 쪽) = +Z.
 * 웹은 사람마다 도형을 따로 그리지만, 여기서는 같은 부위를 모두 모아 한 번에 그린다 (폰에서 재생이 끊기지 않게).
 */

export type Person = {
  id: string;
  color: string;
  number: number;
  /** 무대 가운데가 원점인 자리 · 바닥 높이 */
  x: number;
  y: number;
  z: number;
  facing: number;
  level: number;
  /** 만취 포즈 (숨은 기능) */
  cheers?: boolean;
};

/** 글자 그림판에서 한 칸의 자리 (uv: 왼쪽, 아래, 오른쪽, 위) + 가로세로 비 */
export type AtlasRect = { uv: [number, number, number, number]; aspect: number };
export type AtlasMap = Map<string, AtlasRect>;

const T = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
const R = (x: number, y: number, z: number) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z));
const mul = (...ms: THREE.Matrix4[]) => ms.reduce((a, m) => a.multiply(m), new THREE.Matrix4());

type Pose = {
  /** 부위별 자리 (사람 원점 기준) */
  parts: Record<PartKey, THREE.Matrix4[]>;
  numbers: THREE.Matrix4[];
  /** 누름 판정용: 눕기까지 반영한 몸통 기준 → 사람 기준의 역 */
  hitInverse: THREE.Matrix4;
  /** 이름표 자리 */
  label: { y: number; z: number };
};

type PartKey = "torso" | "head" | "upperArm" | "foreArm" | "thigh" | "shin" | "foot";

function buildPose(level: number, cheers: boolean): Pose {
  const { knee, lean, lie } = poseFor(level);
  const hipY = (THIGH + SHIN) * Math.cos(knee);
  // 눕기: 몸 전체를 뒤로 눕혀 등을 바닥에, 발은 보는 쪽으로. 엉덩이가 제자리에 오게 민다
  const tilt = mul(T(0, 0.15 * lie, hipY * lie), R((-Math.PI / 2) * lie, 0, 0));
  const hips = mul(tilt, T(0, hipY, 0));
  // 마실 때는 윗몸을 곧게 세워 왼쪽으로 돌리고 뒤로 젖힌다
  const torso = cheers ? mul(hips, R(0, Math.PI / 2, 0), R(-0.4 * (1 - lie), 0, 0)) : mul(hips, R(lean, 0, 0));
  const parts: Pose["parts"] = {
    torso: [mul(torso, T(0, 0.3, 0))],
    head: [mul(torso, T(0, 0.8, 0))],
    upperArm: [],
    foreArm: [],
    thigh: [],
    shin: [],
    foot: [],
  };
  for (const side of [-1, 1]) {
    const drink = cheers && side === -1;
    // 숙여도 팔은 아래로 늘어지게
    const shoulder = mul(torso, T(side * 0.2, 0.55, 0), drink ? R(-2.1, 0.9, -0.2) : R(cheers ? 0 : -lean * 0.85, 0, side * 0.12));
    const bend = drink ? -1.35 : (-0.15 - Math.min(level, 2) * 0.2) * (1 - lie) - 0.05 * lie;
    parts.upperArm.push(mul(shoulder, T(0, -0.15, 0)));
    parts.foreArm.push(mul(shoulder, T(0, -0.3, 0), R(bend, 0, 0), T(0, -0.14, 0)));
    // 기본 자세: 발을 어깨 너비로 벌린다
    const hip = mul(hips, T(side * 0.1, 0, 0), R(-knee, 0, side * 0.11));
    const shin = mul(hip, T(0, -THIGH, 0), R(2 * knee, 0, 0));
    parts.thigh.push(mul(hip, T(0, -THIGH / 2, 0)));
    parts.shin.push(mul(shin, T(0, -SHIN / 2, 0)));
    // 발바닥은 바닥에 평평하게
    parts.foot.push(mul(shin, T(0, -SHIN, 0.06), R(-knee, 0, -side * 0.11)));
  }
  const headTop = hipY + Math.cos(lean) * 0.92;
  return {
    parts,
    numbers: [mul(torso, T(0, 0.34, 0.156)), mul(torso, T(0, 0.34, -0.156), R(0, Math.PI, 0))],
    hitInverse: tilt.clone().invert(),
    label: { y: (headTop + 0.3) * (1 - lie) + 0.7 * lie, z: -0.9 * lie },
  };
}

const poses = new Map<string, Pose>();
export function poseOf(p: Person): Pose {
  const key = `${p.level}${p.cheers ? "c" : ""}`;
  let pose = poses.get(key);
  if (!pose) {
    // 이동 중엔 사이 자세가 계속 생긴다: 쌓이지 않게 비운다
    if (poses.size > 200) poses.clear();
    pose = buildPose(p.level, Boolean(p.cheers));
    poses.set(key, pose);
  }
  return pose;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const at = new THREE.Vector3();
const turn = new THREE.Quaternion();
/** 사람 자리 · 방향 */
export function rootOf(p: Person, out: THREE.Matrix4) {
  turn.setFromAxisAngle(Y_AXIS, (p.facing * Math.PI) / 180);
  return out.compose(at.set(p.x, p.y, p.z), turn, ONE);
}

/** 사람 모양에 쓰는 도형 (한 번 만들어 같이 쓴다) */
export function makeGeometry() {
  // 발 밑 화살표: 선택 고리 바깥, 앞(+Z)을 가리킨다
  const arrow = new THREE.ShapeGeometry(
    new THREE.Shape([new THREE.Vector2(0, -0.66), new THREE.Vector2(-0.14, -0.44), new THREE.Vector2(0.14, -0.44)]),
  );
  arrow.applyMatrix4(mul(T(0, 0.012, 0), R(-Math.PI / 2, 0, 0)));
  const ring = new THREE.RingGeometry(0.32, 0.38, 32);
  ring.applyMatrix4(mul(T(0, 0.01, 0), R(-Math.PI / 2, 0, 0)));
  return {
    parts: {
      torso: new THREE.CapsuleGeometry(0.15, 0.3, 4, 12),
      head: new THREE.SphereGeometry(0.11, 16, 12),
      upperArm: new THREE.CapsuleGeometry(0.05, 0.22, 3, 8),
      foreArm: new THREE.CapsuleGeometry(0.045, 0.2, 3, 8),
      thigh: new THREE.CapsuleGeometry(0.07, THIGH - 0.1, 3, 8),
      shin: new THREE.CapsuleGeometry(0.06, SHIN - 0.1, 3, 8),
      foot: new THREE.BoxGeometry(0.1, 0.05, 0.22),
    } satisfies Record<PartKey, THREE.BufferGeometry>,
    number: new THREE.PlaneGeometry(0.25, 0.25),
    arrow,
    ring,
    quad: new THREE.PlaneGeometry(1, 1),
  };
}
export type FigureGeometry = ReturnType<typeof makeGeometry>;
export function disposeGeometry(geo: FigureGeometry) {
  for (const g of [...Object.values(geo.parts), geo.number, geo.arrow, geo.ring, geo.quad]) g.dispose();
}

/** 부위 이름 → 한 사람당 개수 */
const PARTS: [PartKey, number][] = [
  ["torso", 1],
  ["head", 1],
  ["upperArm", 2],
  ["foreArm", 2],
  ["thigh", 2],
  ["shin", 2],
  ["foot", 2],
];

/* ───────── 글자 그리기: 글자 그림판을 같이 쓰는 작은 셰이더 ───────── */

export type AtlasUniform = { value: THREE.Texture | null };

const FADE = "vec4 c = texture2D(map, vUv);";
/** 몸 번호: 그림판의 투명도만 쓰고 색은 사람마다 */
function numberMaterial(map: AtlasUniform, opacity: number) {
  return new THREE.ShaderMaterial({
    uniforms: { map, opacity: { value: opacity } },
    vertexShader: `attribute vec4 rect; attribute vec3 ink; varying vec2 vUv; varying vec3 vInk;
      void main() { vUv = mix(rect.xy, rect.zw, uv); vInk = ink;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform float opacity; varying vec2 vUv; varying vec3 vInk;
      void main() { ${FADE} if (c.a < 0.02) discard; gl_FragColor = vec4(vInk, c.a * opacity); }`,
    transparent: true,
    depthWrite: false,
  });
}
/** 바닥에 눕힌 글자 (무대 숫자) */
export function flatTextMaterial(map: AtlasUniform, opacity: number) {
  return new THREE.ShaderMaterial({
    uniforms: { map, opacity: { value: opacity } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform float opacity; varying vec2 vUv;
      void main() { ${FADE} if (c.a < 0.02) discard; gl_FragColor = vec4(c.rgb, c.a * opacity); }`,
    transparent: true,
    depthWrite: false,
  });
}
/** 늘 화면을 보는 글자 (이름표 · 관객) */
function labelMaterial(map: AtlasUniform, opacity: number, depthTest: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: { map, opacity: { value: opacity } },
    vertexShader: `attribute vec3 at; attribute vec4 rect; attribute vec2 size; varying vec2 vUv;
      void main() { vUv = mix(rect.xy, rect.zw, uv); vec4 mv = modelViewMatrix * vec4(at, 1.0);
        mv.xy += position.xy * size; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; uniform float opacity; varying vec2 vUv;
      void main() { ${FADE} if (c.a < 0.02) discard; gl_FragColor = vec4(c.rgb, c.a * opacity); }`,
    transparent: true,
    depthTest,
    depthWrite: false,
  });
}

const slots = (n: number) => Math.max(8, Math.ceil(n / 8) * 8);

export class Labels {
  mesh: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;
  private cap = 0;
  constructor(
    private quad: THREE.BufferGeometry,
    map: AtlasUniform,
    opacity: number,
    depthTest: boolean,
  ) {
    this.geo = new THREE.InstancedBufferGeometry();
    this.mesh = new THREE.Mesh(this.geo, labelMaterial(map, opacity, depthTest));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  set(items: { x: number; y: number; z: number; text: string }[], height: number, atlas: AtlasMap | null) {
    const shown = atlas ? items.filter((i) => atlas.has(`l:${i.text}`)) : [];
    this.mesh.visible = shown.length > 0;
    if (!atlas || shown.length === 0) return;
    if (shown.length > this.cap) {
      this.cap = slots(shown.length);
      this.geo.dispose();
      this.geo = new THREE.InstancedBufferGeometry();
      // 정점은 복사해 쓴다: 같이 쓰면 이 도형을 버릴 때 다른 글자의 정점까지 지워진다
      const quad = this.quad.clone();
      this.geo.setIndex(quad.index);
      this.geo.setAttribute("position", quad.attributes.position);
      this.geo.setAttribute("uv", quad.attributes.uv);
      this.geo.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3));
      this.geo.setAttribute("rect", new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4));
      this.geo.setAttribute("size", new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 2), 2));
      this.mesh.geometry = this.geo;
    }
    const { at: a, rect, size } = this.geo.attributes;
    shown.forEach((i, k) => {
      const r = atlas.get(`l:${i.text}`)!;
      a.setXYZ(k, i.x, i.y, i.z);
      rect.setXYZW(k, ...r.uv);
      size.setXY(k, height * r.aspect, height);
    });
    for (const attr of [a, rect, size]) attr.needsUpdate = true;
    this.geo.instanceCount = shown.length;
  }
  dispose() {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** 사람들 한 무리. opacity 를 주면 이전 · 다음 대형 자리의 흐린 사람 (이름 · 그림자 없음) */
export class Crowd {
  group = new THREE.Group();
  private skin: THREE.MeshStandardMaterial;
  private dark: THREE.MeshStandardMaterial;
  private ink: THREE.ShaderMaterial;
  private numberGeo: THREE.BufferGeometry | null = null;
  private meshes: { key: PartKey; per: number; mesh: THREE.InstancedMesh }[] = [];
  private numbers: THREE.InstancedMesh | null = null;
  private arrows: THREE.InstancedMesh | null = null;
  private cap = 0;
  private paint = "";
  private solid: boolean;

  constructor(
    private geo: FigureGeometry,
    map: AtlasUniform,
    opacity?: number,
  ) {
    this.solid = opacity == null;
    const fade = opacity == null ? {} : { transparent: true, opacity, depthWrite: false };
    this.skin = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, ...fade });
    this.dark = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8, ...fade });
    this.ink = numberMaterial(map, opacity ?? 1);
  }

  private clear() {
    for (const { mesh } of this.meshes) mesh.dispose();
    this.numbers?.dispose();
    this.arrows?.dispose();
    this.numberGeo?.dispose();
    this.group.clear();
    this.meshes = [];
  }

  private grow(n: number) {
    if (n <= this.cap) return;
    this.clear();
    this.cap = slots(n);
    this.paint = "";
    const add = (g: THREE.BufferGeometry, m: THREE.Material, per: number) => {
      const mesh = new THREE.InstancedMesh(g, m, this.cap * per);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    for (const [key, per] of PARTS) {
      const mesh = add(this.geo.parts[key], key === "foot" ? this.dark : this.skin, per);
      mesh.castShadow = this.solid;
      this.meshes.push({ key, per, mesh });
    }
    this.arrows = add(this.geo.arrow, this.skin, 1);
    this.numberGeo = this.geo.number.clone();
    this.numberGeo.setAttribute("rect", new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 2 * 4), 4));
    this.numberGeo.setAttribute("ink", new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 2 * 3), 3));
    this.numbers = add(this.numberGeo, this.ink, 2);
    this.numbers.renderOrder = 1;
  }

  set(people: Person[], atlas: AtlasMap | null, atlasKey: string) {
    this.group.visible = people.length > 0;
    if (people.length === 0) return;
    this.grow(people.length);
    const root = new THREE.Matrix4();
    const m = new THREE.Matrix4();
    people.forEach((p, i) => {
      rootOf(p, root);
      const pose = poseOf(p);
      for (const { key, per, mesh } of this.meshes) {
        for (let k = 0; k < per; k += 1) m.multiplyMatrices(root, pose.parts[key][k]).toArray(mesh.instanceMatrix.array, (i * per + k) * 16);
      }
      for (let k = 0; k < 2; k += 1) m.multiplyMatrices(root, pose.numbers[k]).toArray(this.numbers!.instanceMatrix.array, (i * 2 + k) * 16);
      root.toArray(this.arrows!.instanceMatrix.array, i * 16);
    });
    for (const { per, mesh } of this.meshes) {
      mesh.count = people.length * per;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.numbers!.count = people.length * 2;
    this.numbers!.instanceMatrix.needsUpdate = true;
    this.numbers!.visible = atlas != null;
    this.arrows!.count = people.length;
    this.arrows!.instanceMatrix.needsUpdate = true;

    // 색 · 번호는 바뀔 때만
    const paint = `${atlasKey}|${people.map((p) => `${p.color}${p.number}`).join()}`;
    if (paint === this.paint) return;
    this.paint = paint;
    const color = new THREE.Color();
    const { rect, ink } = this.numberGeo!.attributes;
    people.forEach((p, i) => {
      color.set(p.color);
      for (const { key, per, mesh } of this.meshes) {
        if (key !== "foot") for (let k = 0; k < per; k += 1) mesh.setColorAt(i * per + k, color);
      }
      this.arrows!.setColorAt(i, color);
      const uv = atlas?.get(`n:${p.number}`)?.uv ?? [0, 0, 0, 0];
      const v = darkInk(p.color) ? 0x14 / 255 : 1;
      for (let k = 0; k < 2; k += 1) {
        rect.setXYZW(i * 2 + k, uv[0], uv[1], uv[2], uv[3]);
        ink.setXYZ(i * 2 + k, v, v, v);
      }
    });
    rect.needsUpdate = true;
    ink.needsUpdate = true;
    for (const { mesh } of this.meshes) if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (this.arrows!.instanceColor) this.arrows!.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.clear();
    this.skin.dispose();
    this.dark.dispose();
    this.ink.dispose();
  }
}
