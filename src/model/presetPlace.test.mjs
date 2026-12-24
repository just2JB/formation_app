import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { presetCatalog } from "./formationModel.js";
import { findPreset, placePreset } from "./presetPlace.js";

const stage = { width: 10, depth: 8 };
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `d${i + 1}`, name: `${i + 1}`, color: "#fff" }));
const baseOf = (list) => Object.fromEntries(list.map((d, i) => [d.id, { x: 1 + i, y: 2 }]));
const mean = (list, axis) => list.reduce((sum, p) => sum + p[axis], 0) / list.length;

describe("고른 배치 찾기", () => {
  const six = presetCatalog(6, stage);
  test("고르지 않았으면 첫 종류의 첫 배치", () => {
    const { item, category } = findPreset(six, { itemKey: null, categoryId: null });
    assert.equal(category, six[0]);
    assert.equal(item, six[0].items[0]);
  });
  test("고른 배치와 그것이 든 종류", () => {
    const want = six[1].items[1];
    const { item, category } = findPreset(six, { itemKey: want.key, categoryId: six[0].id });
    assert.equal(item, want);
    assert.equal(category, six[1]);
  });
  test("인원이 바뀌어 없어진 배치는 같은 모양의 다른 배치로", () => {
    const [shape] = six[0].items[0].key.split(":");
    const { item } = findPreset(six, { itemKey: `${shape}:없는-배치`, categoryId: six[1].id });
    assert.equal(item.key.split(":")[0], shape);
  });
  test("같은 모양도 없으면 고른 종류의 첫 배치", () => {
    const { item, category } = findPreset(six, { itemKey: "없는모양:1", categoryId: six[1].id });
    assert.equal(category, six[1]);
    assert.equal(item, six[1].items[0]);
  });
  test("참여하는 사람이 없으면 배치도 없다", () => {
    assert.deepEqual(findPreset([], { itemKey: "x:1", categoryId: "y" }), { item: null, category: null });
  });
});

describe("무대에 놓기", () => {
  const dancers = people(6);
  const base = baseOf(dancers);
  const [category] = presetCatalog(6, stage);
  const item = category.items[0];

  test("배치가 없으면 앞 대형 그대로", () => {
    assert.equal(placePreset({ item: null, stage, base, joined: dancers, rest: [] }), base);
  });
  test("모두 배치 자리에 하나씩 선다", () => {
    const placed = placePreset({ item, stage, base, joined: dancers, rest: [] });
    const spots = item.spots.map((p) => `${p.x},${p.y}`).sort();
    assert.deepEqual(dancers.map((d) => `${placed[d.id].x},${placed[d.id].y}`).sort(), spots);
  });
  test("빠진 사람은 무대 양쪽 끝으로", () => {
    const joined = dancers.slice(0, 4);
    const [cat] = presetCatalog(4, stage, { withSides: true });
    const placed = placePreset({ item: cat.items[0], stage, base, joined, rest: dancers.slice(4) });
    assert.deepEqual([placed.d5.x, placed.d6.x].sort((a, b) => a - b), [0.5, 9.5]);
  });
  test("고른 사람만 옮기면 서 있던 자리의 가운데에 놓고 나머지는 그대로 둔다", () => {
    const joined = dancers.slice(0, 3);
    const [cat] = presetCatalog(3, stage);
    const near = { ...base, d1: { x: 4, y: 3 }, d2: { x: 5, y: 3 }, d3: { x: 6, y: 3 } };
    const placed = placePreset({ item: cat.items[0], stage, base: near, joined, rest: dancers.slice(3), only: true });
    const moved = joined.map((d) => placed[d.id]);
    assert.ok(Math.abs(mean(moved, "x") - 5) < 0.02);
    assert.ok(Math.abs(mean(moved, "y") - 3) < 0.02);
    assert.deepEqual(placed.d5, near.d5);
  });
  test("가로 간격을 정하면 배율 대신 그 간격이 된다", () => {
    const row = presetCatalog(4, stage).flatMap((c) => c.items).find((i) => new Set(i.spots.map((p) => p.y)).size === 1);
    const joined = dancers.slice(0, 4);
    const placed = placePreset({ item: row, stage, base, joined, rest: [], spread: 3, gap: 1 });
    const xs = joined.map((d) => placed[d.id].x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i += 1) assert.ok(Math.abs(xs[i] - xs[i - 1] - 1) < 0.02);
  });
});
