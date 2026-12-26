import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { REPEAT, besideInQueue, nextRepeat, playerQueue } from "./playerQueue.js";

const files = (...ids) => ids.map((id) => ({ id }));
const SHELF = {
  loose: files("a", "b", "c"),
  folders: [
    { id: "x", items: files("d", "e") },
    { id: "y", items: files("f") },
  ],
};
const ORDER = ["a", "b", "c", "d", "e", "f"];

describe("반복 버튼", () => {
  it("누를 때마다 안 함 · 전체 · 1곡이 차례로 돌아온다", () => {
    const seen = [REPEAT.off];
    for (let i = 0; i < 3; i++) seen.push(nextRepeat(seen[i]));
    assert.deepEqual(seen, [REPEAT.off, REPEAT.all, REPEAT.one, REPEAT.off]);
  });
});

describe("이어서 틀 차례", () => {
  it("폴더 안의 파일은 그 폴더 안에서, 폴더 밖의 파일은 폴더 밖에서 돈다", () => {
    assert.deepEqual(playerQueue(SHELF, ORDER, "e"), { inFolder: true, ids: ["d", "e"] });
    assert.deepEqual(playerQueue(SHELF, ORDER, "b"), { inFolder: false, ids: ["a", "b", "c"] });
  });

  it("트는 동안 목록 순서가 바뀌어도 열 때 보이던 순서를 지킨다. 그사이 들어온 파일은 뒤에 붙는다", () => {
    const later = { ...SHELF, loose: files("c", "new", "a", "b") };
    assert.deepEqual(playerQueue(later, ORDER, "c").ids, ["a", "b", "c", "new"]);
  });

  it("트는 동안 다른 폴더로 옮기면 옮긴 폴더의 차례를 따른다", () => {
    const moved = { loose: files("b", "c"), folders: [{ id: "x", items: files("a", "d", "e") }] };
    assert.deepEqual(playerQueue(moved, ORDER, "a"), { inFolder: true, ids: ["a", "d", "e"] });
  });

  it("끝에서는 처음으로, 처음에서는 끝으로 이어진다", () => {
    const ids = ["a", "b", "c"];
    assert.deepEqual([besideInQueue(ids, "a", 1), besideInQueue(ids, "c", 1), besideInQueue(ids, "a", -1)], ["b", "a", "c"]);
  });

  it("혼자이거나 목록에 없는 파일이면 넘어갈 곳이 없다", () => {
    assert.equal(besideInQueue(["a"], "a", 1), null);
    assert.equal(besideInQueue(["a", "b"], "z", 1), null);
    assert.equal(besideInQueue([], "a", 1), null);
  });
});
