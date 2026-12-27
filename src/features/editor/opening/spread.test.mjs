import assert from "node:assert/strict";
import { test } from "node:test";
import { spread } from "./spread.ts";

const PHONE = [330, 700];
const WIDE = [1120, 660];
const line = (n) => Array.from({ length: n }, (_, i) => ({ x: i, y: 4 }));
const circle = (n) => Array.from({ length: n }, (_, i) => ({ x: Math.cos((2 * Math.PI * i) / n), y: Math.sin((2 * Math.PI * i) / n) }));
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test("모두 화면 안에 서고, 서로 떨어져 있다", () => {
  for (const [w, h] of [PHONE, WIDE]) {
    for (const people of [line(1), line(2), line(5), circle(7), line(16), circle(40), circle(61)]) {
      const { at, room } = spread(people, w, h);
      assert.equal(at.length, people.length);
      for (const { x, y } of at) assert.ok(x > 0 && x < w && y > 0 && y < h, `${people.length}: ${x},${y}`);
      const nearest = Math.min(Infinity, ...at.flatMap((a, i) => at.slice(i + 1).map((b) => gap(a, b))));
      assert.ok(nearest >= room * 0.9, `${people.length}: ${nearest} < ${room}`);
    }
  }
});

test("한 줄로 선 대형도 온 화면을 채운다", () => {
  const [w, h] = PHONE;
  const ys = spread(line(6), w, h).at.map(({ y }) => y);
  assert.ok(Math.min(...ys) < h * 0.2 && Math.max(...ys) > h * 0.8);
});

test("뒤에 선 사람이 앞으로 오지 않고, 같은 줄에서는 왼쪽 사람이 왼쪽에 선다", () => {
  for (const [w, h] of [PHONE, WIDE]) {
    for (const people of [circle(7), circle(24), line(9)]) {
      const { at } = spread(people, w, h);
      people.forEach((a, i) =>
        people.forEach((b, j) => {
          if (a.y < b.y) assert.ok(at[i].y <= at[j].y);
          if (at[i].y === at[j].y && a.x < b.x) assert.ok(at[i].x < at[j].x);
        }),
      );
    }
  }
});

test("자리보다 사람이 많으면 모든 자리에서 나눠 나오고, 적으면 남는 자리가 있다", () => {
  const places = (list) => new Set(list.map(({ x, y }) => `${Math.round(x)},${Math.round(y)}`));
  for (const [w, h] of [PHONE, WIDE]) {
    const five = places(spread(line(5), w, h).at);
    for (const n of [6, 12, 33]) assert.deepEqual(places(spread(circle(n), w, h, 5).at), five, `${n}`);
    for (const place of places(spread(line(2), w, h, 5).at)) assert.ok(five.has(place));
  }
});

test("혼자면 화면 가운데에 선다", () => {
  assert.deepEqual(spread([{ x: 3, y: 9 }], 300, 600), { at: [{ x: 150, y: 300 }], room: 300 });
});
