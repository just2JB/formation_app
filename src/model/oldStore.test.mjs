import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createInitialDoc } from "./formationModel.js";
import { doneIds, oldDocToItem, oldDocsToCopy } from "./oldStore.js";

const at = "2026-12-16T01:02:03.000Z";
const index = JSON.stringify([
  { _id: "local_a", title: "가", updatedAt: at },
  { _id: "local_b", title: "나", updatedAt: "?" },
  { title: "id 없음" },
  null,
]);

describe("옛 저장 방식에서 가져오기", () => {
  it("아직 가져오지 않은 것만 고른다", () => {
    assert.deepEqual(oldDocsToCopy(index, null), [
      { id: "local_a", updatedAt: at },
      { id: "local_b", updatedAt: "1970-01-01T00:00:00.000Z" },
    ]);
    assert.deepEqual(oldDocsToCopy(index, '["local_a","local_b"]'), []);
  });

  it("옛 목록이 없거나 깨졌으면 할 일이 없다", () => {
    assert.deepEqual(oldDocsToCopy(null, null), []);
    assert.deepEqual(oldDocsToCopy("{깨짐", null), []);
    assert.deepEqual(oldDocsToCopy('{"a":1}', null), []);
    assert.deepEqual(doneIds("깨짐"), []);
  });

  it("문서 내용 · id · 고친 때를 그대로 둔다", () => {
    const doc = createInitialDoc("옛 대형", [{ name: "하나" }, { name: "둘" }]);
    const item = oldDocToItem({ id: "local_a", updatedAt: at }, JSON.stringify(doc));
    assert.equal(item._id, "local_a");
    assert.equal(item.updatedAt, at);
    assert.equal(item.title, "옛 대형");
    assert.deepEqual(item.dancers, doc.dancers);
    assert.deepEqual(item.formations, doc.formations);
    assert.equal(item.localAudioUri, null);
  });

  it("없거나 깨진 문서는 건너뛴다", () => {
    for (const raw of [null, "깨짐", "3", "[]", '{"title":"대형 없음"}']) {
      assert.equal(oldDocToItem({ id: "local_a", updatedAt: at }, raw), null);
    }
  });
});
