import assert from "node:assert/strict";
import { test } from "node:test";
import { pickDoc } from "./formationModel.js";
import { dragDancers, nudgeDancers } from "./moveDancers.js";

const doc = pickDoc({
  title: "t",
  stage: { width: 10, depth: 8 },
  dancers: [
    { id: "a", name: "A" },
    { id: "b", name: "B" },
  ],
  formations: [{ id: "f", positions: { a: { x: 2.1, y: 3, facing: 90 }, b: { x: 4, y: 5 } } }],
});
const at = (next) => next.formations[0].positions;

test("잡은 사람을 칸에 맞추고 모두 같은 만큼 옮긴다", () => {
  const { a, b } = at(dragDancers(doc, 0, ["a", "b"], { grabbedId: "a", dx: 1.1, dy: 0.1, snap: true }));
  assert.deepEqual([a.x, a.y], [3, 3]);
  assert.deepEqual([b.x, b.y], [4.9, 5]);
  assert.equal(a.facing, 90);
});

test("칸에 안 맞추면 끈 만큼 그대로", () => {
  const { a } = at(dragDancers(doc, 0, ["a"], { grabbedId: "a", dx: 1.13, dy: -0.2, snap: false }));
  assert.deepEqual([a.x, a.y], [3.23, 2.8]);
});

test("무리가 무대 밖으로 나가지 않게 함께 멈춘다", () => {
  const { a, b } = at(dragDancers(doc, 0, ["a", "b"], { grabbedId: "a", dx: 100, dy: 0, snap: false }));
  assert.ok(Math.abs(b.x - a.x - 1.9) < 1e-9);
  assert.ok(b.x <= 10);
});

test("없는 사람만 고르면 문서를 그대로 준다", () => {
  assert.equal(dragDancers(doc, 0, ["x"], { grabbedId: "x", dx: 1, dy: 1, snap: true }), doc);
});

test("화살표로 옮겨도 무대 안에 남는다", () => {
  const { a } = at(nudgeDancers(doc, 0, ["a", "x"], -50, 0.5));
  assert.equal(a.y, 3.5);
  assert.ok(a.x >= -5);
});
