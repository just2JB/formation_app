import * as THREE from "three";
import { curveAnchors } from "@/model/formationModel";
import { t } from "@/model/i18n";
import {
  DEG,
  FOV,
  HIT_HEIGHT,
  HIT_RADIUS,
  MIN_BEND_PATH,
  fitOrbit,
  orbitAxes,
  orbitPan,
  orbitRotate,
  orbitStep,
  orbitZoom,
  pathPoints,
  rayCylinder,
  rayFloor,
} from "@/model/stage3d";
import type { CurveBend, Curves, Dancer, Point, Positions, StageSpec, XY } from "@/model/types";
import type { CurveWhich } from "../stage/types";
import { BendHandles, HANDLE_Y, type Handle } from "./bendHandles";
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
import { FacingWheel } from "./facingWheel";
import { Lines } from "./lines";
import { buildStage, numberGeometry, type StageMesh } from "./stageMesh";

/**
 * 3D 무대 한 장면 (웹 Formation3D.jsx 의 three.js 부분). 화면 컴포넌트와 떼어 두고, 값이 바뀔 때만 그린다.
 */

export type GLContext = WebGL2RenderingContext & { endFrameEXP?: () => void };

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

export class StageScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 300);
  private geo = makeGeometry();
  private map: AtlasUniform = { value: null };
  private atlas: AtlasMap | null = null;
  private atlasKey = "";

  private stage: StageMesh | null = null;
  private orbit: ReturnType<typeof fitOrbit> | null = null;
  private people: Person[] = [];
  private cheers = new Set<string>();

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
  private handles = new BendHandles(this.scene);
  private wheel = new FacingWheel(this.scene);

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
    this.stage = buildStage(spec);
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
    const numbers = numberGeometry(stage, atlas);
    this.floorText.geometry.dispose();
    this.floorText.visible = Boolean(numbers);
    if (numbers) this.floorText.geometry = numbers;
    this.audience.set([{ x: 0, y: 0.25 - stage.drop, z: stage.shape.bounds.y1 - stage.cz + 1, text: t("관객") }], 0.4, atlas);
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
    const line = (a: Point, b: Point, bend: CurveBend | undefined, y: number) =>
      pathPoints(a, b, bend).map((p: XY) => ({ x: p.x - cx, y, z: p.y - cz }));
    const grab = (which: CurveWhich, d: Dancer, a: Point, b: Point, bend: CurveBend | undefined) => {
      if (!handles || Math.hypot(b.x - a.x, b.y - a.y) <= MIN_BEND_PATH) return;
      (curveAnchors(a, b, bend) as XY[]).forEach((p, slot) => {
        const color = bend ? d.color : "#27272a";
        list.push({ which, id: d.id, slot: slot as 0 | 1, bend: bend ?? null, a, b, at: p, color });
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
    this.handles.set(list, cx, cz);
    this.invalidate();
  }

  /** 방향 정하는 원을 고른 사람들 가운데에. ids 가 없으면 치운다 */
  setRing(ids: string[] | null, facing: number | null, positions: Positions) {
    const pts = (ids ?? []).map((id) => positions[id]).filter(Boolean);
    if (this.stage && pts.length > 0) this.wheel.set(pts, facing, this.stage);
    else this.wheel.clear();
    this.invalidate();
  }

  /** 방향 원을 잡는 동안의 손가락 자리. 놓으면 null */
  setPull(p: XY | null) {
    if (p && this.stage) this.wheel.pullTo(p, this.stage);
    else this.wheel.letGo();
    this.invalidate();
  }

  /** 숨은 기능: 만세 */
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
    const at = this.handles.empty ? null : this.floorAt(p, HANDLE_Y);
    return at && this.handles.near(at);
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
    return this.wheel.spot;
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
    const ring = this.wheel.spot;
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
    this.wheel.dispose();
    this.handles.dispose();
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
}
