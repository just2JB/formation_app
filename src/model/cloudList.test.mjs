import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allDocs, findDoc, parseCloudList, patchDoc, withDoc, withoutDocs } from "./cloudList.js";

const doc = (id, minute, more = {}) => ({ _id: id, title: id, updatedAt: new Date(Date.UTC(2026, 11, 24, 0, minute)).toISOString(), ...more });
const ids = (docs) => docs.map((d) => d._id);
const team = { _id: "t1", name: "팀", teamColor: null, canEdit: true };
const list = () => ({ personal: [doc("a", 5), doc("b", 3)], teams: [team], teamDocs: [doc("x", 4, { teamId: "t1" })] });

describe("클라우드 목록", () => {
  it("모양이 다르면 쓰지 않는다", () => {
    for (const raw of [null, 3, [], {}, { personal: [], teams: [] }]) assert.equal(parseCloudList(raw), null);
    assert.deepEqual(parseCloudList(list()), list());
  });

  it("내 대형과 팀 대형을 최근 것부터 모은다", () => {
    assert.deepEqual(ids(allDocs(list())), ["a", "x", "b"]);
    assert.equal(findDoc(list(), "x").teamId, "t1");
    assert.equal(findDoc(list(), "없음"), null);
  });

  it("지운 대형을 두 쪽 모두에서 뺀다", () => {
    const next = withoutDocs(list(), new Set(["a", "x"]));
    assert.deepEqual([ids(next.personal), ids(next.teamDocs), next.teams], [["b"], [], [team]]);
  });

  it("새 대형은 고친 때에 맞는 자리에 넣는다", () => {
    assert.deepEqual(ids(withDoc(list(), doc("c", 4)).personal), ["a", "c", "b"]);
    const inTeam = withDoc(list(), doc("y", 9, { teamId: "t1" }));
    assert.deepEqual([ids(inTeam.personal), ids(inTeam.teamDocs)], [["a", "b"], ["y", "x"]]);
  });

  it("있는 대형만 고치고, 원래 목록은 그대로 둔다", () => {
    const before = list();
    const next = patchDoc(before, "b", { shareUrl: "https://example.com/b", updatedAt: doc("b", 9).updatedAt });
    assert.deepEqual(ids(next.personal), ["b", "a"]);
    assert.equal(next.personal[0].shareUrl, "https://example.com/b");
    assert.equal(next.personal[0].title, "b");
    assert.deepEqual(before, list());
    assert.equal(patchDoc(before, "없음", { title: "?" }), before);
  });
});
