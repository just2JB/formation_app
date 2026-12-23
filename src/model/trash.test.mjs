import assert from "node:assert/strict";
import test from "node:test";
import { deletedText, leftText } from "./trash.js";

const now = new Date("2026-12-23T12:00:00+09:00").getTime();
const after = (hours) => new Date(now + hours * 3600_000).toISOString();

test("완전히 지워질 때까지 남은 날", () => {
  assert.equal(leftText(after(30 * 24), now), "30일 뒤 완전히 지워져요");
  assert.equal(leftText(after(25), now), "2일 뒤 완전히 지워져요");
  assert.equal(leftText(after(24), now), "곧 완전히 지워져요");
  assert.equal(leftText(after(-1), now), "곧 완전히 지워져요");
  assert.equal(leftText("", now), "");
});

test("지운 날과 지운 사람", () => {
  const at = new Date(2026, 11, 23, 9);
  assert.equal(deletedText(at, "시험가"), "12월 23일 지움 (시험가)");
  assert.equal(deletedText(at, ""), "12월 23일 지움");
  assert.equal(deletedText("없음", "시험가"), "");
});
