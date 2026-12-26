/**
 * 영어 낱말표가 화면의 글과 맞는지 (Node 기본 테스트 도구). 실행: npm test
 * 화면의 글은 소스의 t("…") · k("…") 에서 모은다. 이렇게만 적는 것은 lint 가 지킨다 (scripts/eslintWords.js)
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { en } from "./en/index.js";

const SRC = fileURLToPath(new URL("../../", import.meta.url));
const PARTS = fileURLToPath(new URL("./en/", import.meta.url));

const used = new Map();
for (const file of readdirSync(SRC, { recursive: true }).map(String)) {
  if (!/\.(tsx?|jsx?)$/.test(file) || /[\\/]i18n\.js$/.test(file) || join(SRC, file).startsWith(PARTS)) continue;
  for (const [, text] of readFileSync(join(SRC, file), "utf8").matchAll(/\b[tk]\(\s*("(?:[^"\\]|\\.)*")/g)) used.set(JSON.parse(text), file);
}
const missing = (from, has) => [...from].filter((key) => !has(key));
const holes = (text) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((found) => found[1]))].sort().join();

describe("영어 낱말표", () => {
  test("화면의 글이 모두 있다", () => {
    assert.ok(used.size > 500, `글을 ${used.size}개만 찾았다`);
    assert.deepEqual(missing(used.keys(), (key) => key in en).map((key) => `${key} (${used.get(key)})`), []);
  });
  test("쓰지 않는 글이 없다", () => {
    assert.deepEqual(missing(Object.keys(en), (key) => used.has(key)), []);
  });
  test("값이 들어갈 자리가 같다", () => {
    const wrong = Object.entries(en).filter(([key, value]) => typeof value !== "function" && [value].flat().some((line) => holes(line) !== holes(key)));
    assert.deepEqual(wrong, []);
  });
  test("한글이 남아 있지 않다", () => {
    assert.deepEqual(Object.entries(en).filter(([, value]) => /[가-힣]/.test(String(value))), []);
  });
  test("같은 글을 두 파일에 적지 않았다", async () => {
    const files = readdirSync(PARTS).filter((name) => name !== "index.js");
    const parts = await Promise.all(files.map((name) => import(`./en/${name}`)));
    const keys = parts.flatMap((part) => Object.values(part)).filter((words) => typeof words === "object").flatMap(Object.keys);
    assert.deepEqual(keys.filter((key, i) => keys.indexOf(key) !== i), []);
    assert.equal(keys.length, Object.keys(en).length);
  });
});
