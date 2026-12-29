/** 한글 풀기 단위 테스트 (Node 기본 테스트 도구). 실행: npm test */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { asInitials, initials, jamo } from "./hangul.js";

describe("한글 풀기", () => {
  test("치는 도중의 글자가 다 쓴 낱말의 앞부분이 된다", () => {
    for (const [typing, word] of [["뱃", "배속"], ["밸", "배리"], ["고", "과일"], ["갑", "값"], ["간ㄱ", "간격"], ["ㅂ", "박자"]]) {
      assert.ok(jamo(word).startsWith(jamo(typing)), `${typing} → ${word}`);
    }
    assert.equal(jamo("3D 보기"), "3D ㅂㅗㄱㅣ");
  });
  test("첫소리", () => {
    assert.equal(initials("구간 반복"), "ㄱㄱ ㅂㅂ");
    assert.equal(asInitials("ㅄ"), "ㅂㅅ");
    assert.equal(asInitials("ㄱㄱㅂㅂ"), "ㄱㄱㅂㅂ");
    for (const text of ["", "배ㅅ", "ㅏ", "abc"]) assert.equal(asInitials(text), "", text);
  });
});
