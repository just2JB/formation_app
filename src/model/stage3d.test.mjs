import assert from "node:assert/strict";
import { test } from "node:test";
import {
  STAGE_H,
  createOrbit,
  darkInk,
  fitOrbit,
  gridLines,
  orbitAxes,
  orbitPan,
  orbitRotate,
  orbitStep,
  orbitZoom,
  packAtlas,
  pathPoints,
  poseFor,
  rayCylinder,
  rayFloor,
  snapFacing,
  stageHeights,
} from "./stage3d.js";

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);
const settle = (o) => {
  let n = 0;
  while (orbitStep(o)) if ((n += 1) > 2000) throw new Error("멈추지 않음");
  return n;
};

test("자세: 서기는 곧게, 눕기는 다리를 펴고 뒤로", () => {
  assert.deepEqual(poseFor(0), { knee: 0, lean: 0, lie: 0 });
  assert.equal(poseFor(3).lie, 1);
  near(poseFor(3).knee, 0);
  near(poseFor(2).knee, (75 * Math.PI) / 180);
  // 이동 중 사이 자세가 튀지 않는다
  for (let l = 0; l < 3; l += 0.01) near(poseFor(l).knee, poseFor(l + 0.01).knee, 0.03);
  assert.deepEqual(poseFor(undefined), poseFor(0));
  assert.deepEqual(poseFor(9), poseFor(3));
});

test("방향은 45도씩, 0 이 관객 쪽", () => {
  assert.equal(snapFacing(0, 1), 0);
  assert.equal(snapFacing(1, 0), 90);
  assert.equal(snapFacing(0, -1), 180);
  assert.equal(snapFacing(-1, 0.05), 270);
  assert.equal(snapFacing(-0.05, 1), 0);
});

test("숫자 색: 밝은 몸은 진하게", () => {
  assert.equal(darkInk("#ffffff"), true);
  assert.equal(darkInk("#1d4ed8"), false);
  assert.equal(darkInk("이상한 값"), true);
});

test("무대 아래 공간이 있으면 그 자리만 낮다", () => {
  const flat = stageHeights({ width: 10, depth: 8 });
  assert.equal(flat.heightAt(-1, 4), 0);
  const s = {
    width: 10,
    depth: 8,
    front: 2,
    thrust: { width: 2, depth: 1, offset: 0 },
    marks: [{ id: "a", x: 5, y: 4, shape: "riser", color: "#fff000" }],
  };
  const H = stageHeights(s);
  assert.equal(H.heightAt(1, 1), 0);
  assert.equal(H.heightAt(1, 9), -STAGE_H);
  assert.equal(H.heightAt(5, 8.5), 0); // 돌출 무대 위
  assert.equal(H.heightAt(10, 8), 0); // 테두리는 무대로
  near(H.heightAt(5, 4), 0.4); // 단상 위
});

test("칸 선은 높이가 바뀌는 곳에서 끊긴다", () => {
  const flat = gridLines({ width: 4, depth: 4 });
  assert.equal(flat.length % 6, 0);
  assert.ok(flat.every((v, i) => i % 3 !== 1 || v === 0.003));
  const s = { width: 4, depth: 4, front: 2 };
  const pts = gridLines(s);
  const levels = new Set(pts.filter((_, i) => i % 3 === 1).map((v) => Math.round(v * 1000)));
  assert.deepEqual([...levels].sort((a, b) => a - b), [-797, 3]);
  // 선분마다 양 끝 높이가 같다
  for (let i = 0; i < pts.length; i += 6) assert.equal(pts[i + 1], pts[i + 4]);
});

test("동선 점: 양 끝이 맞고 휘면 가운데를 지난다", () => {
  const p = pathPoints({ x: 0, y: 0 }, { x: 4, y: 0 }, { dx: 0, dy: 1 });
  assert.equal(p.length, 25);
  near(p[0].x, 0);
  near(p[24].x, 4);
  near(p[12].y, 1);
});

test("카메라: 처음 화면은 앞쪽 위에서 무대 가운데", () => {
  const o = createOrbit(10);
  const { position } = orbitAxes(o);
  near(position.x, 0);
  near(position.y, 9.5);
  near(position.z, 12.5);
});

test("카메라: 좁은 화면이면 무대 좌우가 들어올 만큼만 물러난다", () => {
  const corners = [-5, 5].flatMap((x) => [-4, 4].map((z) => ({ x, y: 0, z })));
  assert.deepEqual(fitOrbit(10, corners, 2), createOrbit(10));
  const o = fitOrbit(10, corners, 0.8);
  assert.ok(o.radius > createOrbit(10).radius);
  // 앞 모서리가 화면 끝(96%)에 딱 걸린다
  const { position, right } = orbitAxes(o);
  const look = { x: o.target.x - position.x, y: o.target.y - position.y, z: o.target.z - position.z };
  const len = Math.hypot(look.x, look.y, look.z);
  const at = corners.map((c) => {
    const v = { x: c.x - position.x, y: c.y - position.y, z: c.z - position.z };
    const depth = (v.x * look.x + v.y * look.y + v.z * look.z) / len;
    return Math.abs(v.x * right.x + v.z * right.z) / (depth * Math.tan((19 * Math.PI) / 180) * 0.8);
  });
  near(Math.max(...at), 0.96, 1e-6);
});

test("카메라: 끌면 그만큼 돌고 멈춘다", () => {
  const o = createOrbit(10);
  orbitRotate(o, 100, 0, 400);
  settle(o);
  near(o.theta, -Math.PI / 2, 0.01);
  // 바닥 아래로는 내려가지 않는다
  orbitRotate(o, 0, -4000, 400);
  settle(o);
  near(o.phi, Math.PI / 2 - 0.04);
  assert.equal(orbitStep(o), false);
});

test("카메라: 확대는 거리 2~80m 안에서", () => {
  const o = createOrbit(10);
  const r = o.radius;
  orbitZoom(o, 2);
  settle(o);
  near(o.radius, r / 2);
  orbitZoom(o, 1000);
  settle(o);
  assert.equal(o.radius, 2);
  orbitZoom(o, 1e-6);
  settle(o);
  assert.equal(o.radius, 80);
});

test("카메라: 옮기면 끈 방향으로 무대가 따라온다", () => {
  const o = createOrbit(10);
  orbitPan(o, 100, 0, 400);
  settle(o);
  assert.ok(o.target.x < -1);
  near(o.target.z, 0, 1e-6);
  const { right, up, position } = orbitAxes(o);
  const look = { x: o.target.x - position.x, y: o.target.y - position.y, z: o.target.z - position.z };
  for (const a of [right, up]) near(a.x * look.x + a.y * look.y + a.z * look.z, 0, 1e-6);
  near(right.x * up.x + right.y * up.y + right.z * up.z, 0);
});

test("누른 사람: 옆에서 · 위에서 맞고, 비껴가면 없음", () => {
  near(rayCylinder({ x: 0, y: 1, z: 5 }, { x: 0, y: 0, z: -1 }, 0.3, 1.76), 4.7);
  near(rayCylinder({ x: 0, y: 5, z: 0 }, { x: 0, y: -1, z: 0 }, 0.3, 1.76), 5 - 1.76);
  assert.equal(rayCylinder({ x: 0.5, y: 1, z: 5 }, { x: 0, y: 0, z: -1 }, 0.3, 1.76), null);
  assert.equal(rayCylinder({ x: 0, y: 3, z: 5 }, { x: 0, y: 0, z: -1 }, 0.3, 1.76), null);
  assert.equal(rayCylinder({ x: 0, y: 1, z: 5 }, { x: 0, y: 0, z: 1 }, 0.3, 1.76), null);
});

test("바닥에서 누른 점", () => {
  const p = rayFloor({ x: 0, y: 2, z: 2 }, { x: 0, y: -1, z: -1 }, 0);
  near(p.z, 0);
  assert.equal(rayFloor({ x: 0, y: 2, z: 2 }, { x: 0, y: 1, z: -1 }, 0), null);
});

test("글자 그림판: 겹치지 않고 그림 안에 들어간다", () => {
  const labels = ["관객", "0", "2", "2", ...Array.from({ length: 60 }, (_, i) => `댄서 이름${i}`), "가".repeat(30)];
  const a = packAtlas(labels, 60, (t) => t.length * 44);
  assert.equal(a.width, 2048);
  assert.ok(a.height <= 4096);
  assert.equal(a.cells.filter((c) => c.key === "l:2").length, 1);
  assert.equal(a.cells.filter((c) => c.kind === "number").length, 60);
  for (const c of a.cells) assert.ok(c.x >= 0 && c.x + c.w <= a.width && c.y + c.h <= a.height, c.key);
  for (let i = 0; i < a.cells.length; i += 1) {
    for (let j = i + 1; j < a.cells.length; j += 1) {
      const p = a.cells[i];
      const q = a.cells[j];
      const apart = p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y;
      assert.ok(apart, `${p.key} / ${q.key}`);
    }
  }
  assert.equal(packAtlas(["가"], 0, () => 44).height, 96);
});
