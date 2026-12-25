import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { uniqueName } from "./uniqueName.js";

describe("겹치지 않는 이름", () => {
  it("같은 이름이 없으면 그대로, 있으면 비어 있는 가장 작은 번호", () => {
    assert.equal(uniqueName("새 대형", [], 40), "새 대형");
    assert.equal(uniqueName("새 대형", ["새 대형"], 40), "새 대형 2");
    assert.equal(uniqueName("새 대형", ["새 대형", "새 대형 2", "새 대형 4"], 40), "새 대형 3");
  });

  it("이름이 최대 길이여도 번호가 잘리지 않는다", () => {
    const long = "가".repeat(10);
    assert.equal(uniqueName(long, [long], 10), `${"가".repeat(8)} 2`);
  });
});
