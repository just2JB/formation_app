/*
 * 화면의 말. 한국어 글이 그대로 찾는 말이다:
 *   t("새 대형")                    한국어면 그대로, 영어면 낱말표의 글
 *   t("{n}명", { n: 3 })            { } 에 값을 넣는다. 영어의 단수 · 복수는 n 으로 고른다
 *   t("대형#탭")                    같은 한국어를 다르게 옮길 때 뒤에 쓰임을 붙인다 (화면에는 # 앞만 보인다)
 *   k("기기")                       모듈을 읽을 때 정해지는 글: 적어만 두고 보일 때 t() 로 푼다
 * 낱말표에 없는 글은 한국어로 나온다. 빠진 글은 npm test 가, t() 없이 적은 글은 lint 가 알려 준다.
 */

/** @typedef {{ readonly words: string }} Words k() 로 적어 둔 글. t() 로 풀어야 글자가 된다 */
/** @typedef {Record<string, string | string[] | ((params: any) => string)>} WordList 배열은 [하나일 때, 여럿일 때] */

/** 고를 수 있는 말. 기기에 몇 번째인지로 남으니 새 말은 뒤에 더한다 */
export const LANGS = [
  { code: "ko", name: "한국어" },
  { code: "en", name: "English" },
];

/** @type {Map<string, WordList>} */
const lists = new Map();
let now = () => "ko";

/** 지금 말 (ko, en) */
export const lang = () => now();

/** 지금 말을 정하는 곳. 앱은 설정값, 웹은 주소와 설정값 @param {() => string} read */
export function setLangSource(read) {
  now = read;
}

/** @param {string} code @param {WordList} words */
export function addWords(code, words) {
  lists.set(code, Object.assign(Object.create(null), words));
}

/** 그 말의 낱말표를 받아 두었는지. 한국어는 늘 있다 @param {string} code */
export const hasWords = (code) => code === "ko" || lists.has(code);

/** 기기가 쓰는 말들 가운데 우리가 할 수 있는 첫 말. 없으면 영어 @param {readonly (string | null | undefined)[]} wanted */
export function pickLang(wanted) {
  const codes = wanted.map((tag) => String(tag ?? "").toLowerCase().split(/[-_]/)[0]);
  return codes.find((code) => LANGS.some((one) => one.code === code)) ?? "en";
}

/** @param {string} text @returns {Words} */
export const k = (text) => /** @type {any} */ (text);

const NOTE = /#[가-힣]+$/;

/** @param {string | Words} text @param {Record<string, string | number>} [params] @returns {string} */
export function t(text, params) {
  const key = String(text);
  const found = lists.get(now())?.[key];
  if (typeof found === "function") return found(params ?? {});
  const line = (Array.isArray(found) ? found[params?.n === 1 ? 0 : 1] : found) ?? key.replace(NOTE, "");
  return params ? line.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? "")) : line;
}
