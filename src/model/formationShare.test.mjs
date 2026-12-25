import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialDoc } from "./formationModel.js";
import {
  buildShareFile,
  fitText,
  layoutSheet,
  parseShareFile,
  safeFileName,
  sheetPages,
  textWidth,
  wrapLines,
} from "./formationShare.js";

const sample = () => createInitialDoc("곡", [{ name: "민수", memberId: "m1" }, { name: "지수", memberId: "m2" }]);

describe("대형 파일", () => {
  it("댄서 이름은 번호로, 팀원 연결 · 음원은 빼고 다시 읽힌다", () => {
    const file = buildShareFile({ ...sample(), audioAssetId: "a1" });
    assert.deepEqual(file.dancers.map((d) => d.name), ["댄서 1", "댄서 2"]);
    assert.ok(file.dancers.every((d) => d.memberId == null));
    assert.ok(!("audioAssetId" in file));
    const back = parseShareFile(`\uFEFF${JSON.stringify(file)}`);
    assert.equal(back.audioAssetId, null);
    assert.equal(back.title, "곡");
    assert.deepEqual(back.formations[0].positions, file.formations[0].positions);
  });

  it("대형 파일이 아니거나 더 새 버전이면 거절", () => {
    assert.throws(() => parseShareFile("{}"), /대형 파일이 아니에요/);
    assert.throws(() => parseShareFile("not json"), /대형 파일이 아니에요/);
    assert.throws(() => parseShareFile(JSON.stringify({ ...buildShareFile(sample()), version: 2 })), /더 새 버전/);
  });

  it("모양이 어긋난 값은 범위 안으로 고치고, 고칠 수 없으면 거절", () => {
    const file = buildShareFile(sample());
    const [a, b] = file.dancers.map((d) => d.id);
    file.dancers[0].color = "red";
    file.dancers[0].name = 5;
    file.formations = [
      {
        id: "f1",
        name: null,
        holdMs: "x",
        positions: { [a]: { x: 999, y: -5, facing: -90, level: 9 }, [b]: { x: "a", y: 1 }, ghost: { x: 1, y: 1 } },
        curves: { [a]: { dx: 0, dy: 0 }, [b]: { dx: 1, dy: 999 } },
        centerId: "ghost",
        note: 3,
      },
    ];
    const back = parseShareFile(JSON.stringify(file));
    const f = back.formations[0];
    assert.equal(back.dancers[0].color, "#ff655c");
    assert.equal(back.dancers[0].name, "5");
    assert.deepEqual(f.positions, { [a]: { x: back.stage.width, y: 0, facing: 270, level: 3 } });
    assert.deepEqual(f.curves, { [b]: { dx: 1, dy: Math.max(back.stage.width, back.stage.depth) } });
    assert.deepEqual([f.name, f.holdMs, f.note, f.centerId], ["", 4000, "3", null]);

    assert.throws(() => parseShareFile(JSON.stringify({ ...file, formations: [] })), /하나 이상/);
    assert.throws(() => parseShareFile(JSON.stringify({ ...file, dancers: [{ id: "a" }, { id: "a" }] })), /인원 정보/);
    assert.throws(() => parseShareFile(JSON.stringify({ ...file, dancers: [{ id: "__proto__" }] })), /인원 정보/);
    assert.throws(() => parseShareFile(JSON.stringify({ ...file, formations: [null] })), /대형 정보/);
  });

  it("파일 이름 정리", () => {
    assert.equal(safeFileName('a/b:c*?"<>|'), "abc");
    assert.equal(safeFileName("  "), "대형");
  });
});

describe("정리표", () => {
  it("장 나누기: 12개까지 한 장, 넘치면 고르게", () => {
    const sizes = (n) => sheetPages(n).map((r) => r.to - r.from);
    assert.deepEqual(sizes(12), [12]);
    assert.deepEqual(sizes(13), [7, 6]);
    assert.deepEqual(sizes(25), [9, 8, 8]);
  });

  it("글을 폭 안에서 나누고 줄인다", () => {
    const lines = wrapLines("가나다라마바사\n끝", 10, 30, 6);
    assert.deepEqual(lines, ["가나다", "라마바", "사", "끝"]);
    assert.deepEqual(wrapLines("가나다라마바사\n끝", 10, 30, 2), ["가나다", "라마…"]);
    assert.equal(fitText("홍길동", 11, 64), "홍길동");
    const long = fitText("아주아주긴이름이에요", 11, 64);
    assert.ok(long.endsWith("…") && textWidth(long, 11) <= 64);
  });

  it("크기와 그릴 것", () => {
    const doc = sample();
    const one = layoutSheet(doc);
    assert.equal(one.width, 28 * 2 + 340);
    assert.equal(one.items.filter((i) => i.t === "circle").length, 2);
    assert.ok(one.items.some((i) => i.text === "민수"));
    assert.ok(!layoutSheet(doc, { names: false }).items.some((i) => i.text === "민수"));

    // 관객 위: 같은 자리가 180° 돌아간다
    const [x, y] = [one, layoutSheet(doc, { flipped: true })].map((s) => s.items.filter((i) => i.t === "circle").map((i) => i.cx));
    const mid = 28 + 340 / 2;
    x.forEach((cx, i) => assert.ok(Math.abs(cx - mid + (y[i] - mid)) < 1e-6));

    // 메모가 있으면 그 줄만큼 길어진다
    const noted = { ...doc, formations: [{ ...doc.formations[0], note: "첫 줄\n둘째 줄" }] };
    assert.equal(layoutSheet(noted).height - one.height, 6 + 18 * 2);
    assert.equal(layoutSheet(noted, { notes: false }).height, one.height);
  });
});
