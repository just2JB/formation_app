/** 화면의 말 단위 테스트 (Node 기본 테스트 도구). 실행: npm test */
import { test, describe, afterEach } from "node:test";
import assert from "node:assert/strict";
import { addWords, hasWords, k, lang, pickLang, setLangSource, t } from "./i18n.js";

describe("화면의 말", () => {
  afterEach(() => setLangSource(() => "ko"));
  addWords("en", {
    "새 대형": "New project",
    "{n}명": ["{n} dancer", "{n} dancers"],
    "{a}에서 {b}로": "To {b} from {a}",
    "대형#탭": "Projects",
    "{m}월 {d}일": ({ m, d }) => `${["Jan", "Feb"][m - 1]} ${d}`,
  });

  test("한국어면 적은 그대로 나온다", () => {
    assert.equal(lang(), "ko");
    assert.equal(t("새 대형"), "새 대형");
    assert.equal(t("{n}명", { n: 1 }), "1명");
    assert.equal(t("대형#탭"), "대형");
    assert.equal(t("{m}월 {d}일", { m: 2, d: 3 }), "2월 3일");
  });
  test("영어면 낱말표의 글로 나온다", () => {
    setLangSource(() => "en");
    assert.equal(t("새 대형"), "New project");
    assert.equal(t(k("새 대형")), "New project");
    assert.equal(t("대형#탭"), "Projects");
    assert.equal(t("{m}월 {d}일", { m: 2, d: 3 }), "Feb 3");
    assert.equal(t("{a}에서 {b}로", { a: "A", b: "B" }), "To B from A");
  });
  test("하나와 여럿을 가른다", () => {
    setLangSource(() => "en");
    assert.deepEqual([0, 1, 2].map((n) => t("{n}명", { n })), ["0 dancers", "1 dancer", "2 dancers"]);
  });
  test("낱말표에 없으면 한국어로, 쓰임 표시는 빼고", () => {
    setLangSource(() => "en");
    assert.equal(t("없는 글#단추"), "없는 글");
    assert.equal(t("toString"), "toString");
    assert.equal(t("C#"), "C#");
  });
  test("값에 든 { } 는 건드리지 않는다", () => {
    assert.equal(t("{a}에서 {b}로", { a: "{b}", b: "끝" }), "{b}에서 끝로");
  });
  test("기기의 말에서 고른다", () => {
    assert.equal(pickLang(["ko-KR", "en-US"]), "ko");
    assert.equal(pickLang(["ja-JP", "ko_KR"]), "ko");
    assert.equal(pickLang(["EN-gb"]), "en");
    assert.equal(pickLang(["ja-JP", "fr"]), "en");
    assert.equal(pickLang([null, undefined]), "en");
    assert.equal(pickLang([]), "en");
  });
  test("낱말표를 받아 두었는지", () => {
    assert.deepEqual(["ko", "en", "ja"].map(hasWords), [true, true, false]);
  });
});
