import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { curveAnchors, distanceMarks, markObject } from "@/model/formationModel";
import {
  DEG,
  FOV,
  HIT_HEIGHT,
  HIT_RADIUS,
  MIN_BEND_PATH,
  PATH_POINTS,
  fitOrbit,
  gridLines,
  orbitAxes,
  orbitPan,
  orbitRotate,
  orbitStep,
  orbitZoom,
  pathPoints,
  rayCylinder,
  rayFloor,
  stageHeights,
} from "@/model/stage3d";
import type { CurveBend, Dancer, Point, StageMark, StageSpec } from "@/model/types";
import type { CurveWhich } from "../stage/types";
import {
  Crowd,
  Labels,
  disposeGeometry,
  flatTextMaterial,
  makeGeometry,
  poseOf,
  rootOf,
  type AtlasMap,
  type AtlasUniform,
  type Person,
} from "./crowd";

/**
 * 3D 무대 한 장면 (웹 Formation3D.jsx 의 three.js 부분). 화면 컴포넌트와 떼어 두고, 값이 바뀔 때만 그린다.
 */

export type GLContext = WebGL2RenderingContext & { endFrameEXP?: () => void };
type XY = { x: number; y: number };
type Positions = Record<string, Point>;
type Curves = Record<string, CurveBend>;

export type Trails = {
  dancers: Dancer[];
  positions: Positions;
  ghost: Positions | null;
  curves: Curves | null;
  nextGhost: Positions | null;
  nextFrom: Positions | null;
  nextCurves: Curves | null;
  /** 휘기 손잡이를 보일지 */
  handles: boolean;
};
export type Handle = {
  which: CurveWhich;
  id: string;
  slot: 0 | 1;
  bend: CurveBend | null;
  a: Point;
  b: Point;
  /** 손잡이 자리 (저장 좌표) */
  at: XY;
};
type Ring = { c: XY; r: number; y: number };

const HANDLE_Y = 0.035;
const HANDLE_HIT = 0.26;
/** 바닥 면을 살짝 뒤로: 낮은 각도에서도 칸 선 · 숫자가 바닥에 묻히지 않는다 */
const BEHIND = { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 };
const FLAT = new THREE.Matrix4().makeRotationX(-Math.PI / 2);

/** 선분 여러 개를 한 번에 그리는 묶음 (꼭짓점마다 색) */
class Lines {
  mesh: THREE.LineSegments;
  private cap = 0;
  constructor(private mat: THREE.LineBasicMaterial | THREE.LineDashedMaterial) {
    this.mesh = new THREE.LineSegments(new THREE.BufferGeometry(), mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  set(paths: { pts: { x: number; y: number; z: number }[]; color: string }[]) {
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

/** 마킹(바닥 테이프) · 사물(큐브 · 계단 · 단상 · 기둥). 테이프와 사물을 각각 한 덩어리로 */
function buildMarks(marks: StageMark[], cx: number, cz: number, base: (x: number, y: number) => number) {
  const solids: THREE.BufferGeometry[] = [];
  const tapes: THREE.BufferGeometry[] = [];
  const color = new THREE.Color();
  for (const m of marks) {
    const root = new THREE.Matrix4()
      .makeTranslation(m.x - cx, base(m.x, m.y), m.y - cz)
      .multiply(new THREE.Matrix4().makeRotationY(-(m.rot || 0) * DEG));
    color.set(m.color);
    const put = (g: THREE.BufferGeometry, list: THREE.BufferGeometry[], x: number, y: number, z: number, spin = 0) => {
      g.translate(x, y, z);
      if (spin) g.rotateY(spin);
      g.applyMatrix4(root);
      const n = g.attributes.position.count;
      const c = new Float32Array(n * 3);
      for (let i = 0; i < n; i += 1) color.toArray(c, i * 3);
      g.setAttribute("color", new THREE.BufferAttribute(c, 3));
      list.push(g);
    };
    const obj = markObject(m) as { w: number; d: number; h: number; round?: boolean; steps?: number } | null;
    if (obj?.round) {
      put(new THREE.CylinderGeometry(obj.w / 2, obj.w / 2, obj.h, 28), solids, 0, obj.h / 2, 0);
    } else if (obj?.steps) {
      // 앞(+Z)이 첫 칸, 뒤로 갈수록 높게
      const step = obj.d / obj.steps;
      for (let i = 0; i < obj.steps; i += 1) {
        const h = (obj.h * (i + 1)) / obj.steps;
        put(new THREE.BoxGeometry(obj.w, h, step), solids, 0, h / 2, obj.d / 2 - (i + 0.5) * step);
      }
    } else if (obj) {
      put(new THREE.BoxGeometry(obj.w, obj.h, obj.d), solids, 0, obj.h / 2, 0);
    } else {
      // 바닥 테이프: 2D 그림과 같은 선
      const S = 0.17;
      const W = 0.045;
      const y = 0.006;
      const tape = (w: number, d: number, z = 0, spin = 0) => put(new THREE.BoxGeometry(w, 0.004, d), tapes, 0, y, z, spin);
      if (m.shape === "dot") tape(0.14, 0.14);
      else if (m.shape === "line") tape(S * 2.8, W);
      else if (m.shape === "plus") {
        tape(S * 2, W);
        tape(W, S * 2);
      } else if (m.shape === "x") {
        // X 자는 45° 돌린 +자
        tape(S * 2.8, W, 0, Math.PI / 4);
        tape(W, S * 2.8, 0, Math.PI / 4);
      } else {
        // T 자: 가로 막대가 무대 뒤쪽
        tape(S * 2, W, -S);
        tape(W, S * 2);
      }
    }
  }
  const join = (list: THREE.BufferGeometry[]) => {
    if (list.length === 0) return null;
    const g = mergeGeometries(list);
    for (const x of list) x.dispose();
    return g;
  };
  return { solids: join(solids), tapes: join(tapes) };
}

/** 무대 바닥 · 칸 · 마킹 */
function buildStage(stage: StageSpec) {
  const H = stageHeights(stage) as ReturnType<typeof stageHeights>;
  const { shape, outline, drop, base, cx, cz } = H;
  const group = new THREE.Group();
  const trash: { dispose: () => void }[] = [];
  const add = <O extends THREE.Mesh | THREE.LineSegments>(o: O) => {
    trash.push(o.geometry, o.material as THREE.Material);
    group.add(o);
    return o;
  };

  if (shape.floor) {
    const f = shape.floor;
    const plane = add(
      new THREE.Mesh(
        new THREE.PlaneGeometry(f.x1 - f.x0, f.y1 - f.y0),
        new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 1, ...BEHIND }),
      ),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.set((f.x0 + f.x1) / 2 - cx, -drop - 0.002, (f.y0 + f.y1) / 2 - cz);
    plane.receiveShadow = true;
  }

  // 본무대 + 돌출 무대: 두께 있는 판 (아래 공간이 있으면 그 바닥까지)
  const thick = drop || 0.25;
  const slab = add(
    new THREE.Mesh(
      new THREE.ExtrudeGeometry(new THREE.Shape(outline.map((p: XY) => new THREE.Vector2(p.x - cx, -(p.y - cz)))), {
        depth: thick,
        bevelEnabled: false,
      }),
      new THREE.MeshStandardMaterial({ color: 0x232327, roughness: 0.9, ...BEHIND }),
    ),
  );
  slab.rotation.x = -Math.PI / 2;
  slab.position.y = -thick;
  slab.receiveShadow = true;

  const segments = (points: number[], color: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color })));
  };
  segments(gridLines(stage, H), 0x3a3a40);
  segments([0, 0.004, -cz, 0, 0.004, cz], 0x6b6b73); // 가운데 세로선

  const { solids, tapes } = buildMarks(stage.marks ?? [], cx, cz, base);
  for (const g of [solids, tapes]) {
    if (!g) continue;
    const mesh = add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.7 })));
    mesh.castShadow = g === solids;
    mesh.receiveShadow = true;
  }
  return { ...H, group, dispose: () => trash.forEach((d) => d.dispose()) };
}

/** 무대 숫자 자리: 바닥 테이프처럼 앞 · 왼쪽 가장자리 안쪽 (2D 와 같은 자리) */
function numberSpots(stage: StageSpec, shape: ReturnType<typeof stageHeights>["shape"]) {
  const st = shape.thrust;
  const frontAt = (x: number) =>
    st && x >= st.x - 1e-6 && x <= st.x + st.width + 1e-6 ? shape.depth + st.depth : shape.depth;
  const { xs, ys } = distanceMarks(stage) as { xs: { x: number; label: number }[]; ys: { y: number; label: number }[] };
  return [
    ...xs.map(({ x, label }) => ({ x, y: frontAt(x) - 0.2, text: String(label) })),
    ...ys.map(({ y, label }) => ({ x: 0.22, y, text: String(label) })),
  ];
}
/** 글자 그림판에 넣을 무대 글자들 */
export const stageTexts = (stage: StageSpec): string[] => [
  "관객",
  ...new Set(numberSpots(stage, (stageHeights(stage) as ReturnType<typeof stageHeights>).shape).map((s) => s.text)),
];

export class StageScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 300);
  private geo = makeGeometry();
  private map: AtlasUniform = { value: null };
  private atlas: AtlasMap | null = null;
  private atlasKey = "";

  private stage: (ReturnType<typeof buildStage> & { spec: StageSpec }) | null = null;
  private orbit: ReturnType<typeof fitOrbit> | null = null;
  private people: Person[] = [];
  private cheers = new Set<string>();
  private handles: Handle[] = [];
  private ringInfo: Ring | null = null;

  private crowd = new Crowd(this.geo, this.map);
  private prev = new Crowd(this.geo, this.map, 0.22);
  private next = new Crowd(this.geo, this.map, 0.14);
  private names = new Labels(this.geo.quad, this.map, 1, false);
  private audience = new Labels(this.geo.quad, this.map, 0.7, true);
  private floorText = new THREE.Mesh(new THREE.BufferGeometry(), flatTextMaterial(this.map, 0.75));
  private picked: THREE.InstancedMesh;
  private pathPrev = new Lines(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7 }));
  private pathNext = new Lines(
    new THREE.LineDashedMaterial({ vertexColors: true, dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0.8 }),
  );
  private dots: THREE.InstancedMesh | null = null;
  private edges: THREE.InstancedMesh | null = null;
  private ring: { group: THREE.Group; r: number; knob: THREE.Mesh; spoke: THREE.Line; dispose: () => void } | null = null;
  private pull: { line: THREE.Line; dot: THREE.Mesh; dispose: () => void } | null = null;

  private width = 1;
  private height = 1;
  private raf = 0;
  /** 크기를 바꾼 뒤 더 그릴 횟수 */
  private settle = 0;
  private dead = false;
  private paused = false;
  /** 그린 뒤에 할 일 (설정 창 자리 맞추기) */
  afterFrame: (() => void) | null = null;

  constructor(
    private gl: GLContext,
    canvas: HTMLCanvasElement | null,
  ) {
    // 네이티브: 캔버스가 없으니 크기만 가진 것을 준다
    const surface = canvas ?? { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {} };
    this.renderer = new THREE.WebGLRenderer({
      canvas: surface as unknown as HTMLCanvasElement,
      context: gl,
      antialias: true,
      alpha: true,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // 카메라만 돌 때는 그림자를 다시 만들지 않는다
    this.renderer.shadowMap.autoUpdate = false;

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x303036, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(4, 12, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25 });
    this.scene.add(sun);

    this.floorText.visible = false;
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    this.picked = new THREE.InstancedMesh(this.geo.ring, white, 64);
    this.picked.frustumCulled = false;
    this.picked.count = 0;
    this.names.mesh.renderOrder = 10;
    this.scene.add(
      this.crowd.group,
      this.prev.group,
      this.next.group,
      this.names.mesh,
      this.audience.mesh,
      this.floorText,
      this.picked,
      this.pathPrev.mesh,
      this.pathNext.mesh,
    );
  }

  /* ───────── 값 넣기 ───────── */

  resize(width: number, height: number, ratio: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.home();
    // 안드로이드 GLView 는 그림을 한 번 내보낸 뒤에야 새 크기로 바뀐다: 한 번만 그리면 옛 크기 그림이 늘어난 채 남는다
    this.settle = 3;
    this.invalidate();
  }

  /** 글자 그림판이 준비되면. 이름 · 번호는 이어서 setPeople · setTrails 를 다시 불러야 보인다 */
  setAtlas(texture: THREE.Texture, atlas: AtlasMap, key: string) {
    this.map.value?.dispose();
    this.map.value = texture;
    this.atlas = atlas;
    this.atlasKey = key;
    this.drawTexts();
    this.invalidate();
  }

  setStage(spec: StageSpec) {
    if (this.stage) {
      this.scene.remove(this.stage.group);
      this.stage.dispose();
    }
    this.stage = { ...buildStage(spec), spec };
    this.scene.add(this.stage.group);
    this.home();
    this.drawTexts();
    this.touch();
  }

  /** 카메라는 처음 한 번만 제자리로 (무대 · 화면 크기를 바꿔도 보던 쪽 그대로) */
  private home() {
    if (this.orbit || !this.stage || this.width <= 1) return;
    const { cx, cz, drop, size, shape } = this.stage;
    const b = shape.bounds;
    const corners = [b.x0, b.x1].flatMap((x) => [b.y0, b.y1].map((y) => ({ x: x - cx, y: -drop, z: y - cz })));
    this.orbit = fitOrbit(size, corners, this.width / this.height);
  }

  /** 무대 숫자 · 관객 글자 */
  private drawTexts() {
    const { stage, atlas } = this;
    if (!stage || !atlas) return;
    const quads: THREE.BufferGeometry[] = [];
    for (const { x, y, text } of numberSpots(stage.spec, stage.shape)) {
      const r = atlas.get(`l:${text}`);
      if (!r) continue;
      const g = new THREE.PlaneGeometry(0.34 * r.aspect, 0.34);
      const [u0, v0, u1, v1] = r.uv;
      const { uv } = g.attributes;
      for (let i = 0; i < uv.count; i += 1) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
      g.applyMatrix4(FLAT);
      g.translate(x - stage.cx, 0.006, y - stage.cz);
      quads.push(g);
    }
    this.floorText.geometry.dispose();
    this.floorText.visible = quads.length > 0;
    if (quads.length > 0) this.floorText.geometry = mergeGeometries(quads);
    for (const g of quads) g.dispose();
    this.audience.set([{ x: 0, y: 0.25 - stage.drop, z: stage.shape.bounds.y1 - stage.cz + 1, text: "관객" }], 0.4, atlas);
  }

  private personAt(d: Dancer, n: number, p: Point): Person {
    const { cx, cz, heightAt } = this.stage!;
    return {
      id: d.id,
      color: d.color,
      number: n,
      x: p.x - cx,
      y: heightAt(p.x, p.y),
      z: p.y - cz,
      facing: p.facing || 0,
      level: p.level || 0,
      cheers: this.cheers.has(d.id),
    };
  }

  setPeople(dancers: Dancer[], positions: Positions, selected: string[]) {
    if (!this.stage) return;
    const names: { x: number; y: number; z: number; text: string }[] = [];
    this.people = [];
    dancers.forEach((d, i) => {
      const p = positions[d.id];
      if (!p) return;
      const who = this.personAt(d, i + 1, p);
      const { label } = poseOf(who);
      const a = who.facing * DEG;
      this.people.push(who);
      names.push({ x: who.x + Math.sin(a) * label.z, y: who.y + label.y, z: who.z + Math.cos(a) * label.z, text: d.name });
    });
    this.crowd.set(this.people, this.atlas, this.atlasKey);
    this.names.set(names, 0.26, this.atlas);
    const chosen = new Set(selected);
    const m = new THREE.Matrix4();
    let n = 0;
    for (const p of this.people) if (chosen.has(p.id) && n < 64) this.picked.setMatrixAt(n++, rootOf(p, m));
    this.picked.count = n;
    this.picked.visible = n > 0;
    this.picked.instanceMatrix.needsUpdate = true;
    this.touch();
  }

  /** 이전 대형(흐린 사람 + 실선) · 다음 대형(더 흐린 사람 + 점선) · 휘기 손잡이 */
  setTrails({ dancers, positions, ghost, curves, nextGhost, nextFrom, nextCurves, handles }: Trails) {
    if (!this.stage) return;
    const { cx, cz } = this.stage;
    const before: Person[] = [];
    const after: Person[] = [];
    const solid: Parameters<Lines["set"]>[0] = [];
    const dashed: Parameters<Lines["set"]>[0] = [];
    const list: Handle[] = [];
    const colors: string[] = [];
    const line = (a: Point, b: Point, bend: CurveBend | undefined, y: number) =>
      pathPoints(a, b, bend).map((p: XY) => ({ x: p.x - cx, y, z: p.y - cz }));
    const grab = (which: CurveWhich, d: Dancer, a: Point, b: Point, bend: CurveBend | undefined) => {
      if (!handles || Math.hypot(b.x - a.x, b.y - a.y) <= MIN_BEND_PATH) return;
      (curveAnchors(a, b, bend) as XY[]).forEach((p, slot) => {
        list.push({ which, id: d.id, slot: slot as 0 | 1, bend: bend ?? null, a, b, at: p });
        colors.push(bend ? d.color : "#27272a");
      });
    };
    dancers.forEach((d, i) => {
      const now = positions[d.id];
      if (!now) return;
      const from = ghost?.[d.id];
      if (from) {
        const bend = curves?.[d.id];
        before.push(this.personAt(d, i + 1, from));
        solid.push({ pts: line(from, now, bend, 0.02), color: d.color });
        grab("prev", d, from, now, bend);
      }
      const to = nextGhost?.[d.id];
      if (to) {
        const start = nextFrom?.[d.id] ?? now;
        const bend = nextCurves?.[d.id];
        after.push(this.personAt(d, i + 1, to));
        dashed.push({ pts: line(start, to, bend, 0.025), color: d.color });
        grab("next", d, start, to, bend);
      }
    });
    this.prev.set(before, this.atlas, this.atlasKey);
    this.next.set(after, this.atlas, this.atlasKey);
    this.pathPrev.set(solid);
    this.pathNext.set(dashed);
    this.setHandles(list, colors);
    this.invalidate();
  }

  private setHandles(list: Handle[], colors: string[]) {
    this.handles = list;
    if (list.length > (this.dots?.instanceMatrix.count ?? 0)) {
      this.dropHandles();
      const cap = Math.ceil(list.length / 16) * 16;
      const make = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => {
        g.applyMatrix4(FLAT);
        const mesh = new THREE.InstancedMesh(g, m, cap);
        mesh.frustumCulled = false;
        mesh.renderOrder = order;
        this.scene.add(mesh);
        return mesh;
      };
      const mat = { transparent: true, opacity: 0.95, depthTest: false, depthWrite: false };
      this.dots = make(new THREE.CircleGeometry(0.09, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, ...mat }), 15);
      this.edges = make(new THREE.RingGeometry(0.09, 0.125, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, ...mat }), 16);
    }
    if (!this.dots || !this.edges) return;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    list.forEach((h, i) => {
      m.makeTranslation(h.at.x - this.stage!.cx, HANDLE_Y, h.at.y - this.stage!.cz);
      this.dots!.setMatrixAt(i, m);
      this.edges!.setMatrixAt(i, m);
      this.dots!.setColorAt(i, c.set(colors[i]));
    });
    for (const mesh of [this.dots, this.edges]) {
      mesh.count = list.length;
      mesh.visible = list.length > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
  }

  private dropHandles() {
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

  /** 방향 정하는 원: 고른 사람들 가운데에, 손잡이를 돌려 8방향 */
  setRing(ids: string[] | null, facing: number | null, positions: Positions) {
    const pts = (ids ?? []).map((id) => positions[id]).filter(Boolean);
    if (!this.stage || pts.length === 0) {
      this.dropRing();
      this.invalidate();
      return;
    }
    const { cx, cz, heightAt } = this.stage;
    const c = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
    const r = Math.max(0.9, ...pts.map((p) => Math.hypot(p.x - c.x, p.y - c.y) + 0.6));
    const y = Math.max(...pts.map((p) => heightAt(p.x, p.y))) + 0.03;
    // 크기가 그대로면 도형은 두고 자리만 옮긴다
    if (!this.ring || Math.abs(this.ring.r - r) > 1e-4) {
      this.dropRing();
      this.ring = this.makeRing(r);
      this.scene.add(this.ring.group);
    }
    const { group, knob, spoke } = this.ring;
    group.position.set(c.x - cx, y, c.y - cz);
    knob.rotation.y = (facing ?? 0) * DEG;
    spoke.rotation.y = knob.rotation.y;
    (knob.material as THREE.MeshBasicMaterial).opacity = facing == null ? 0.5 : 1;
    this.ringInfo = { c, r, y };
    this.invalidate();
  }

  private makeRing(r: number) {
    const group = new THREE.Group();
    const trash: { dispose: () => void }[] = [];
    const white = (opacity: number) => ({ color: 0xffffff, transparent: true, opacity, depthTest: false });
    const flat = (g: THREE.BufferGeometry, opacity: number) => {
      const mat = new THREE.MeshBasicMaterial(white(opacity));
      const mesh = new THREE.Mesh(g, mat);
      trash.push(g, mat);
      group.add(mesh);
      return mesh;
    };
    flat(new THREE.RingGeometry(r - 0.03, r + 0.03, 64).applyMatrix4(FLAT), 0.85);
    const ticks = Array.from({ length: 8 }, (_, k) => {
      const a = (k * Math.PI) / 4;
      return new THREE.CircleGeometry(0.06, 16).applyMatrix4(FLAT).translate(Math.sin(a) * r, 0.001, Math.cos(a) * r);
    });
    flat(mergeGeometries(ticks), 0.6);
    for (const t of ticks) t.dispose();
    // 손잡이 + 가운데에서 이어지는 선 (둘 다 0° 에 그려 두고 돌린다)
    const knob = flat(new THREE.CircleGeometry(0.17, 24).applyMatrix4(FLAT).translate(0, 0.002, r), 1);
    const spokeGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.002, 0), new THREE.Vector3(0, 0.002, r)]);
    const spokeMat = new THREE.LineBasicMaterial(white(0.6));
    trash.push(spokeGeo, spokeMat);
    const spoke = new THREE.Line(spokeGeo, spokeMat);
    group.add(spoke);
    group.traverse((o) => {
      o.renderOrder = 20;
    });
    return { group, r, knob, spoke, dispose: () => trash.forEach((d) => d.dispose()) };
  }

  private dropRing() {
    this.ringInfo = null;
    if (!this.ring) return;
    this.scene.remove(this.ring.group);
    this.ring.dispose();
    this.ring = null;
  }

  /** 방향 원을 잡는 동안: 가운데에서 손가락 자리까지 선 + 점 */
  setPull(p: XY | null) {
    const ring = this.ringInfo;
    if (!p || !ring || !this.stage) {
      if (!this.pull) return;
      this.scene.remove(this.pull.line, this.pull.dot);
      this.pull.dispose();
      this.pull = null;
      this.invalidate();
      return;
    }
    if (!this.pull) {
      const mat = new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false });
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const dotGeo = new THREE.RingGeometry(0.09, 0.15, 24).applyMatrix4(FLAT);
      const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false });
      const line = new THREE.Line(geo, mat);
      const dot = new THREE.Mesh(dotGeo, dotMat);
      line.frustumCulled = false;
      line.renderOrder = 21;
      dot.renderOrder = 21;
      this.scene.add(line, dot);
      this.pull = { line, dot, dispose: () => [mat, geo, dotGeo, dotMat].forEach((d) => d.dispose()) };
    }
    const { cx, cz } = this.stage;
    const y = ring.y + 0.004;
    const { position } = this.pull.line.geometry.attributes;
    position.setXYZ(0, ring.c.x - cx, y, ring.c.y - cz);
    position.setXYZ(1, p.x - cx, y, p.y - cz);
    position.needsUpdate = true;
    this.pull.dot.position.set(p.x - cx, y, p.y - cz);
    this.invalidate();
  }

  /** 숨은 기능: 만취 시그니처 포즈 */
  setCheers(id: string, on: boolean) {
    if (on) this.cheers.add(id);
    else this.cheers.delete(id);
    for (const p of this.people) if (p.id === id) p.cheers = on;
    this.crowd.set(this.people, this.atlas, this.atlasKey);
    this.touch();
  }
  isCheering = (id: string) => this.cheers.has(id);

  /* ───────── 화면 돌리기 · 확대 ───────── */

  rotate(dx: number, dy: number) {
    if (this.orbit) orbitRotate(this.orbit, dx, dy, this.height);
    this.invalidate();
  }
  zoom(ratio: number) {
    if (this.orbit) orbitZoom(this.orbit, ratio);
    this.invalidate();
  }
  panBy(dx: number, dy: number) {
    if (this.orbit) orbitPan(this.orbit, dx, dy, this.height);
    this.invalidate();
  }

  /* ───────── 누른 자리 찾기 (화면 px → 무대) ───────── */

  private ray(p: XY) {
    this.camera.updateMatrixWorld();
    const o = this.camera.position;
    const d = new THREE.Vector3((p.x / this.width) * 2 - 1, 1 - (p.y / this.height) * 2, 0.5)
      .unproject(this.camera)
      .sub(o)
      .normalize();
    return { o, d };
  }

  /** 누른 사람 (몸을 감싼 기둥 · 발 밑 화살표) */
  dancerAt(p: XY): string | null {
    const { o, d } = this.ray(p);
    let best: string | null = null;
    let near = Infinity;
    const inv = new THREE.Matrix4();
    for (const who of this.people) {
      rootOf(who, inv).invert();
      const lo = o.clone().applyMatrix4(inv);
      const ld = d.clone().transformDirection(inv);
      const spot = rayFloor(lo, ld, 0.012);
      const onArrow = spot && spot.z >= 0.44 && spot.z <= 0.66 && Math.abs(spot.x) <= (0.14 * (0.66 - spot.z)) / 0.22;
      const { hitInverse } = poseOf(who);
      const body = rayCylinder(lo.applyMatrix4(hitInverse), ld.transformDirection(hitInverse), HIT_RADIUS, HIT_HEIGHT);
      const t = Math.min(body ?? Infinity, onArrow ? spot.t : Infinity);
      if (t < near) {
        near = t;
        best = who.id;
      }
    }
    return best;
  }

  handleAt(p: XY): Handle | null {
    if (this.handles.length === 0) return null;
    const at = this.floorAt(p, HANDLE_Y);
    if (!at) return null;
    let best: Handle | null = null;
    let near = HANDLE_HIT;
    for (const h of this.handles) {
      const dist = Math.hypot(h.at.x - at.x, h.at.y - at.y);
      if (dist <= near) {
        near = dist;
        best = h;
      }
    }
    return best;
  }

  /** 높이 y 인 바닥에서 누른 점 (저장 좌표) */
  floorAt(p: XY, y: number): XY | null {
    if (!this.stage) return null;
    const { o, d } = this.ray(p);
    const hit = rayFloor(o, d, y);
    return hit ? { x: hit.x + this.stage.cx, y: hit.z + this.stage.cz } : null;
  }
  heightOf = (id: string) => this.people.find((p) => p.id === id)?.y ?? 0;
  get ringSpot() {
    return this.ringInfo;
  }

  private project(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height, z: v.z };
  }

  /** 화면 네모 안 사람들 (허리 높이 기준) */
  dancersIn(x0: number, y0: number, x1: number, y1: number): string[] {
    return this.people
      .filter((p) => {
        const s = this.project(p.x, p.y + 0.9, p.z);
        return s.z < 1 && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1;
      })
      .map((p) => p.id);
  }

  /** 방향 원 + 사람 키 높이까지의 화면 범위 (설정 창이 가리지 않게) */
  ringBox() {
    const ring = this.ringInfo;
    if (!ring || !this.stage) return null;
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (let k = 0; k < 16; k += 1) {
      const a = (k / 16) * Math.PI * 2;
      for (const up of [0, 1.9]) {
        const s = this.project(
          ring.c.x - this.stage.cx + Math.sin(a) * ring.r,
          ring.y + up,
          ring.c.y - this.stage.cz + Math.cos(a) * ring.r,
        );
        box.x0 = Math.min(box.x0, s.x);
        box.x1 = Math.max(box.x1, s.x);
        box.y0 = Math.min(box.y0, s.y);
        box.y1 = Math.max(box.y1, s.y);
      }
    }
    return box;
  }

  /* ───────── 그리기 ───────── */

  /** 사람 · 무대가 바뀌었다: 그림자도 다시 */
  private touch() {
    this.renderer.shadowMap.needsUpdate = true;
    this.invalidate();
  }

  /** 다음 프레임에 그린다 (화면 돌리기처럼 한 프레임에 여러 번 바뀔 때) */
  invalidate() {
    if (this.raf || this.dead || this.paused) return;
    this.raf = requestAnimationFrame(this.frame);
  }

  /**
   * 기다리던 그리기를 지금 한다. 재생 중엔 화면이 프레임마다 새로 그려지느라 바빠서,
   * 다음 프레임을 기다리면 두 번에 한 번꼴로 밀린다
   */
  flush() {
    if (!this.raf || this.dead || this.paused) return;
    cancelAnimationFrame(this.raf);
    this.frame();
  }

  /** 앱이 뒤로 가면 그리지 않는다 (iOS 는 뒤에서 그리면 앱이 꺼진다) */
  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.invalidate();
  }

  private frame = () => {
    this.raf = 0;
    if (this.dead || !this.orbit) return;
    const moving = orbitStep(this.orbit);
    const { position } = orbitAxes(this.orbit);
    const { target } = this.orbit;
    this.camera.position.set(position.x, position.y, position.z);
    this.camera.lookAt(target.x, target.y, target.z);
    this.renderer.render(this.scene, this.camera);
    this.gl.endFrameEXP?.();
    this.afterFrame?.();
    if (moving || this.settle > 0) {
      this.settle = Math.max(0, this.settle - 1);
      this.invalidate();
    }
  };

  dispose() {
    this.dead = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.afterFrame = null;
    this.setPullOff();
    this.dropRing();
    this.dropHandles();
    this.stage?.dispose();
    for (const c of [this.crowd, this.prev, this.next, this.names, this.audience, this.pathPrev, this.pathNext]) c.dispose();
    this.floorText.geometry.dispose();
    this.floorText.material.dispose();
    (this.picked.material as THREE.Material).dispose();
    this.picked.dispose();
    this.map.value?.dispose();
    disposeGeometry(this.geo);
    this.renderer.dispose();
  }
  private setPullOff() {
    this.pull?.dispose();
    this.pull = null;
  }
}
