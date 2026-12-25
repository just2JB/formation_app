import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchIndex, parseIndex, parseOldShelf, putSummary, sortRecent, summarize } from "./choreoShelf.js";
import { createInitialDoc, totalDurationMs } from "./formationModel.js";

const at = (minute) => new Date(Date.UTC(2026, 11, 24, 0, minute)).toISOString();
const item = (id, minute, title = id) => ({ ...createInitialDoc(title, [{ name: "하나" }, { name: "둘" }]), _id: id, updatedAt: at(minute) });
const ids = (list) => list.map((s) => s._id);

describe("기기 대형 목록", () => {
  it("요약에는 카드에 보일 것만 담는다", () => {
    const doc = item("local_a", 1, "봄 공연");
    const [first] = doc.formations;
    const [one] = doc.dancers;
    const moved = { ...first, id: "f2", positions: { [one.id]: { x: 1, y: 2, facing: 90 } } };
    const two = { ...doc, formations: [first, moved] };
    const summary = summarize(two);
    assert.equal(summary.title, "봄 공연");
    assert.equal(summary.dancerCount, 2);
    assert.equal(summary.formationCount, 2);
    assert.equal(summary.durationMs, totalDurationMs(two));
    assert.equal(summary.preview.w, doc.stage.width);
    assert.deepEqual(summary.preview.dots[0], { ...first.positions[one.id], c: one.color, to: { x: 1, y: 2 } });
    assert.equal(summary.preview.dots[1].to, null);
    assert.equal("dancers" in summary, false);
  });

  it("네모 하나로 그릴 수 없는 무대는 나머지 모양도 담는다", () => {
    const doc = item("local_a", 1);
    assert.equal("extra" in summarize(doc).preview, false);
    const thrust = { width: 4, depth: 2, offset: 0 };
    const stage = { ...doc.stage, front: 1.5, left: 0, thrust, grid: 0.5 };
    assert.deepEqual(summarize({ ...doc, stage }).preview.extra, { front: 1.5, thrust, grid: 0.5 });
  });

  it("표가 없거나 깨졌으면 빈 표로 본다", () => {
    for (const raw of [null, "", "{깨짐", "3", '{"a":1}']) assert.deepEqual(parseIndex(raw), []);
    const good = summarize(item("local_a", 1));
    assert.deepEqual(parseIndex(JSON.stringify([good, null, { title: "id 없음" }, { _id: "local_b", title: "그림 없음" }])), [good]);
  });

  it("표에 없는 대형은 새로 읽고, 대형이 없는 요약은 뺀다", () => {
    const index = ["local_a", "local_b", "local_a"].map((id, i) => summarize(item(id, i)));
    const { kept, missing } = matchIndex(index, new Set(["local_a", "local_c"]));
    assert.deepEqual(ids(kept), ["local_a"]);
    assert.deepEqual(missing, ["local_c"]);
  });

  it("고친 대형이 맨 앞으로 온다", () => {
    const list = sortRecent([1, 3, 2].map((m) => summarize(item(`local_${m}`, m))));
    assert.deepEqual(ids(list), ["local_3", "local_2", "local_1"]);
    const next = putSummary(list, summarize(item("local_1", 9, "고침")));
    assert.deepEqual(ids(next), ["local_1", "local_3", "local_2"]);
    assert.equal(next[0].title, "고침");
    assert.deepEqual(ids(list), ["local_3", "local_2", "local_1"]);
  });

  it("고친 때를 모르는 대형은 뒤에 둔다", () => {
    const odd = { ...summarize(item("local_x", 0)), updatedAt: "?" };
    assert.deepEqual(ids(putSummary([odd], summarize(item("local_1", 1)))), ["local_1", "local_x"]);
  });

  it("예전 저장 자리에서 읽을 수 있는 대형만 꺼낸다", () => {
    const good = item("local_a", 1);
    assert.deepEqual(parseOldShelf(JSON.stringify([good, null, { _id: "local_b" }, { ...good, _id: 3 }])), [good]);
    assert.deepEqual(parseOldShelf("[]"), []);
    assert.equal(parseOldShelf("{깨짐"), null);
    assert.equal(parseOldShelf('{"a":1}'), null);
  });
});
