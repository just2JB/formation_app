import assert from "node:assert/strict";
import { test } from "node:test";
import { formatBytes } from "./bytes.js";

const MB = 1024 * 1024;

test("없거나 아주 작은 크기는 말로 적는다", () => {
  assert.equal(formatBytes(0), "없음");
  assert.equal(formatBytes(-1), "없음");
  assert.equal(formatBytes(NaN), "없음");
  assert.equal(formatBytes(500), "1MB 미만");
});

test("100MB 보다 작으면 소수 첫째 자리까지, 크면 정수로 적는다", () => {
  assert.equal(formatBytes(MB), "1MB");
  assert.equal(formatBytes(8.44 * MB), "8.4MB");
  assert.equal(formatBytes(240.6 * MB), "241MB");
});

test("1GB 부터는 GB 로 적는다", () => {
  assert.equal(formatBytes(1023.9 * MB), "1GB");
  assert.equal(formatBytes(1024 * MB), "1GB");
  assert.equal(formatBytes(1.26 * 1024 * MB), "1.3GB");
});
