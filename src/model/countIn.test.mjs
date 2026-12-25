import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { countInAt, countInDone, planCountIn, shownCountIn } from "./countIn.js";
import { COUNT_5678, gridCount, tempoGrid } from "./formationModel.js";

const grid = tempoGrid(120, 1000, []); // 박 0 = 1초, 0.5초 간격

describe("박자로 세는 시작 카운트", () => {
  it("시작 앞 4박을 센다", () => {
    const p = planCountIn({ grid, startAt: 5000, endMs: 60000, option: 4 });
    assert.equal(p.from, 3000 - 150);
    assert.deepEqual([p.countIn.first, p.countIn.go, p.countIn.until], [4, 7, 5000]);
  });
  it("시작 위치를 가까운 박에 맞춘다", () => {
    assert.equal(planCountIn({ grid, startAt: 5200, endMs: 60000, option: 4 }).countIn.until, 5000);
    assert.equal(planCountIn({ grid, startAt: 5300, endMs: 60000, option: 4 }).countIn.until, 5500);
  });
  it("곡 맨 앞이라 박이 모자라면 있는 만큼만, 없으면 바로 시작", () => {
    const early = planCountIn({ grid: tempoGrid(120, 0, []), startAt: 1000, endMs: 60000, option: 4 });
    assert.deepEqual([early.countIn.first, early.countIn.go], [0, 1]);
    assert.equal(planCountIn({ grid: tempoGrid(120, 0, []), startAt: 0, endMs: 60000, option: 4 }).countIn, null);
  });
  it("5·6·7·8 은 앞의 5박부터 8박까지", () => {
    const p = planCountIn({ grid, startAt: 9000, endMs: 60000, option: COUNT_5678 }); // 9초 = 박 16 (1박)
    assert.equal(gridCount(p.countIn.first, grid).beat, 5);
    assert.equal(p.countIn.go, p.countIn.first + 3);
    const mid = planCountIn({ grid, startAt: 10000, endMs: 60000, option: COUNT_5678 }); // 박 18 = 3박
    assert.equal(gridCount(mid.countIn.first, grid).beat, 5);
    assert.equal(mid.countIn.first, 12);
  });
  it("템포가 없거나 카운트를 안 쓰면 null", () => {
    assert.equal(planCountIn({ grid: null, startAt: 0, endMs: 1000, option: 4 }), null);
    assert.equal(planCountIn({ grid, startAt: 0, endMs: 1000, option: 0 }), null);
  });
});

describe("세는 동안 보일 숫자", () => {
  const shown = (countIn, times, g = grid) => times.map((t) => countInAt(countIn, t, g));

  it("첫 카운트 박부터 마지막 카운트 박까지만", () => {
    const { countIn } = planCountIn({ grid, startAt: 5000, endMs: 60000, option: 4 }); // 박 4~7 = 5·6·7·8박
    assert.deepEqual(shown(countIn, [2900, 3000, 3499, 3500, 4000, 4500, 4999, 5000]), [null, 5, 5, 6, 7, 8, 8, null]);
    assert.equal(countInDone(countIn, 4900), false);
    assert.equal(countInDone(countIn, 4990), true);
  });
  it("곡 맨 앞에서 5·6·7·8 이 모자라면 뒤쪽 숫자만", () => {
    const early = tempoGrid(120, 0, []);
    const { countIn } = planCountIn({ grid: early, startAt: 1000, endMs: 60000, option: COUNT_5678 });
    assert.equal(countIn.fixed, true);
    assert.deepEqual(shown(countIn, [0, 500, 1000], early), [7, 8, null]);
  });
});

describe("보일 시작 카운트", () => {
  it("초로 셀 때 5·6·7·8 은 4초다", () => {
    assert.deepEqual(shownCountIn(COUNT_5678, false), { value: 4, text: "4초", on: true });
    assert.equal(shownCountIn(COUNT_5678, true).value, COUNT_5678);
    assert.equal(shownCountIn(8, true).text, "8박");
    assert.equal(shownCountIn(0, true).on, false);
  });
});
