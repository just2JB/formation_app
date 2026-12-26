import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { distanceMarks, markObject } from "@/model/formationModel";
import { t } from "@/model/i18n";
import { DEG, gridLines, stageHeights } from "@/model/stage3d";
import type { StageMark, StageSpec, XY } from "@/model/types";
import type { AtlasMap } from "./crowd";

/** 세워 그린 도형을 바닥에 눕힌다 */
export const FLAT = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
/** 바닥 면을 살짝 뒤로: 낮은 각도에서도 칸 선 · 숫자가 바닥에 묻히지 않는다 */
const BEHIND = { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 };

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
export function buildStage(stage: StageSpec) {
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
  return { ...H, spec: stage, group, dispose: () => trash.forEach((d) => d.dispose()) };
}
export type StageMesh = ReturnType<typeof buildStage>;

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
  t("관객"),
  ...new Set(numberSpots(stage, (stageHeights(stage) as ReturnType<typeof stageHeights>).shape).map((s) => s.text)),
];

/** 무대 숫자들을 바닥에 놓은 한 덩어리. 그림판에 글자가 없으면 null */
export function numberGeometry({ spec, shape, cx, cz }: StageMesh, atlas: AtlasMap) {
  const quads: THREE.BufferGeometry[] = [];
  for (const { x, y, text } of numberSpots(spec, shape)) {
    const r = atlas.get(`l:${text}`);
    if (!r) continue;
    const g = new THREE.PlaneGeometry(0.34 * r.aspect, 0.34);
    const [u0, v0, u1, v1] = r.uv;
    const { uv } = g.attributes;
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
    g.applyMatrix4(FLAT);
    g.translate(x - cx, 0.006, y - cz);
    quads.push(g);
  }
  if (quads.length === 0) return null;
  const all = mergeGeometries(quads);
  for (const g of quads) g.dispose();
  return all;
}
