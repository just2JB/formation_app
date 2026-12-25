/* 웹 DancerPanel.jsx의 한글 초성 검색 그대로 이식 */
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const toCho = (text: string) =>
  [...text]
    .map((ch) => {
      const code = ch.charCodeAt(0) - 0xac00;
      return code >= 0 && code < 11172 ? CHO[Math.floor(code / 588)] : ch;
    })
    .join("");
const isChoOnly = (q: string) => [...q].every((ch) => CHO.includes(ch) || ch === " ");

export function nameMatches(name: string, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const n = String(name ?? "").toLowerCase();
  if (n.includes(q)) return true;
  return isChoOnly(q) && toCho(n).includes(q.replace(/\s/g, ""));
}
