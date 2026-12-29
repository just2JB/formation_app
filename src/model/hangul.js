/** 한글을 치는 순서대로 푼다: 다 쓰지 않은 글자("뱃")도 낱말("배속")의 앞부분으로 알아보게 */

const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const JONG = " ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";
/** 두 번에 나눠 치는 글자 @type {Record<string, string>} */
const PAIRS = {
  ㅘ: "ㅗㅏ", ㅙ: "ㅗㅐ", ㅚ: "ㅗㅣ", ㅝ: "ㅜㅓ", ㅞ: "ㅜㅔ", ㅟ: "ㅜㅣ", ㅢ: "ㅡㅣ",
  ㄳ: "ㄱㅅ", ㄵ: "ㄴㅈ", ㄶ: "ㄴㅎ", ㄺ: "ㄹㄱ", ㄻ: "ㄹㅁ", ㄼ: "ㄹㅂ", ㄽ: "ㄹㅅ", ㄾ: "ㄹㅌ", ㄿ: "ㄹㅍ", ㅀ: "ㄹㅎ", ㅄ: "ㅂㅅ",
};
const FIRST = 0xac00;
const COUNT = 11172;

/** @param {string} text @param {(cho: string, jung: string, jong: string) => string} join */
const spell = (text, join) =>
  [...text]
    .map((ch) => {
      const at = ch.charCodeAt(0) - FIRST;
      return at >= 0 && at < COUNT ? join(CHO[Math.floor(at / 588)], JUNG[Math.floor((at % 588) / 28)], JONG[at % 28].trim()) : ch;
    })
    .join("");
/** @param {string} text */
const split = (text) => [...text].map((ch) => PAIRS[ch] ?? ch).join("");

/** 치는 순서대로 푼 낱자 @param {string} text */
export const jamo = (text) => split(spell(text, (cho, jung, jong) => cho + jung + jong));

/** 첫소리만 @param {string} text */
export const initials = (text) => spell(text, (cho) => cho);

/** 첫소리로만 적었으면 푼 것, 아니면 "". 자판은 "ㅂㅅ"을 "ㅄ"으로 붙여 준다 @param {string} text */
export function asInitials(text) {
  const all = split(text);
  return all && [...all].every((ch) => CHO.includes(ch)) ? all : "";
}
