import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cardAt } from "./cardGrid.js";

const GRID = { cols: 2, width: 100, height: 80, gap: 10, rowGap: 20, left: 16, top: 4 };
const at = (x, y, count = 5) => cardAt(GRID, count, x, y);

describe("카드 자리", () => {
  it("줄과 칸으로 카드를 찾는다", () => {
    assert.deepEqual([at(16, 4), at(116, 84), at(126, 4), at(20, 110), at(130, 110), at(20, 210)], [0, 0, 1, 2, 3, 4]);
  });

  it("카드 사이와 바깥은 아무 카드도 아니다", () => {
    assert.deepEqual([at(120, 10), at(20, 95), at(10, 10), at(230, 10), at(20, 0)], [-1, -1, -1, -1, -1]);
  });

  it("마지막 줄의 빈칸은 카드가 아니다", () => {
    assert.equal(at(130, 210), -1);
    assert.equal(at(20, 310), -1);
  });
});
