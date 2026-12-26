/**
 * 클라우드 대형의 판단 부분 (순수 함수): 어디에 저장된 대형인지, 기기에 남은 것과 서버 것 가운데 무엇을 쓸지.
 */

import { t } from "./i18n.js";

/** 서버가 만든 id(24자리 16진수)면 클라우드 대형, "local_…" 이면 기기 대형 */
export function isCloudId(id) {
  return /^[0-9a-f]{24}$/i.test(String(id ?? ""));
}

/** 0 도 뜻이 있는 값 (자리). 나머지 0 은 없는 것과 같다 */
const ZERO_COUNTS = new Set(["x", "y", "dx", "dy", "dx2", "dy2"]);

function tidy(value, key) {
  if (typeof value === "number") {
    const n = Math.round(value * 100) / 100;
    return n === 0 && !ZERO_COUNTS.has(key) ? undefined : n + 0;
  }
  if (typeof value === "string") {
    const text = value.trim();
    // 색은 서버가 소문자로 저장한다
    return (/^#[0-9a-f]{6}$/i.test(text) ? text.toLowerCase() : text) || undefined;
  }
  if (Array.isArray(value)) {
    const list = value.map((item) => tidy(item) ?? null);
    return list.length > 0 ? list : undefined;
  }
  if (value && typeof value === "object") {
    const out = {};
    for (const k of Object.keys(value).sort()) {
      const v = tidy(value[k], k);
      if (v !== undefined) out[k] = v;
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }
  return value || undefined;
}

/**
 * 내용이 같은 문서인지. 서버는 저장할 때 소수점을 줄이고 기본값(방향 0 · 빈 메모)을 빼므로 그 차이는 같은 것으로 본다.
 * 저장은 됐는데 답을 못 받아 다시 보낸 경우, 내가 저장한 것을 '다른 사람이 고침'으로 보지 않게 쓴다.
 */
export function sameContent(a, b) {
  return JSON.stringify(tidy(a)) === JSON.stringify(tidy(b));
}

/** 내용의 짧은 지문: 보냈는데 답을 못 받은 것을 통째로 들고 있지 않고 알아보게 */
export function contentMark(doc) {
  const text = JSON.stringify(tidy(doc)) ?? "";
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${text.length.toString(36)}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

/** 답을 못 받은 채 고쳐 보내기를 되풀이해도 끝없이 쌓이지 않게 */
const SENT_MAX = 20;
/** 보내기 직전에 적어 둔다 */
export function addSent(sent, doc) {
  const mark = contentMark(doc);
  return sent.includes(mark) ? sent : [...sent, mark].slice(-SENT_MAX);
}

/**
 * 열어 둔 대형을 서버의 지금 모습과 맞춘다.
 * mine: { version, doc, edited, sent } 화면(또는 기기에 남은 것). edited: 서버에 아직 없는 변경이 있는지. 없으면 null
 *   sent: 보냈는데 답을 못 받은 내용의 지문들 (addSent)
 * server: { version, doc }
 * @returns {"server"|"keep"|"adopt"|"conflict"}
 *  server 서버 것을 보여 준다 · keep 보던 것 그대로 · adopt 서버에 있는 것이 내가 보낸 것이다 (버전만 맞추고 이어서 저장한다) · conflict 둘 다 바뀌었다
 */
export function reconcile(mine, server) {
  if (!mine) return "server";
  if (mine.version === server.version) return "keep";
  if (!mine.edited) return "server";
  return sameContent(mine.doc, server.doc) || mine.sent?.includes(contentMark(server.doc)) ? "adopt" : "conflict";
}

/**
 * 서버에 저장하지 못한 까닭. status: 서버의 답 (답이 없으면 undefined)
 * @returns {"offline"|"signin"|"conflict"|"gone"|"denied"|"invalid"|"error"}
 */
export function saveFailure(status) {
  if (status == null) return "offline";
  if (status === 401) return "signin";
  if (status === 409) return "conflict";
  if (status === 404) return "gone";
  if (status === 403) return "denied";
  // 다시 보내도 같은 답이 온다
  if (status === 400 || status === 413) return "invalid";
  return "error";
}

/** 기다렸다가 저절로 다시 보내 볼 만한 실패인지 */
export function willRetry(kind) {
  return kind === "offline" || kind === "error";
}

/** 클라우드와 기기를 오갈 때: 그쪽에만 있는 연결(음원 파일 · 팀원)은 뺀다 */
export function detached(doc) {
  return { ...doc, audioAssetId: null, dancers: doc.dancers.map((d) => ({ ...d, memberId: null })) };
}

/** 서버가 받아 주는 음원 (서버 utils/audioFiles.js 와 같은 값) */
export const CLOUD_AUDIO_MAX = 50 * 1024 * 1024;
export const CLOUD_AUDIO_FILES = 5;
const CLOUD_AUDIO_EXT = ["mp3", "m4a", "aac", "wav", "ogg", "flac"];

const extOf = (text) => /\.([a-z0-9]{2,5})$/i.exec(String(text ?? "").split(/[?#]/)[0])?.[1].toLowerCase() ?? "";

/** 올릴 때 쓸 파일 이름. 이름에 확장자가 없거나 다르면 실제 파일의 것을 붙인다. 못 올리는 형식이면 null */
export function uploadName(name, uri) {
  const base = String(name ?? "").trim() || t("음원");
  const ext = extOf(base);
  if (CLOUD_AUDIO_EXT.includes(ext)) return base;
  const real = extOf(uri);
  if (!CLOUD_AUDIO_EXT.includes(real)) return null;
  return `${ext ? base.slice(0, -ext.length - 1) : base}.${real}`;
}

/** 받은 음원을 둘 파일의 확장자 (주소에서). 재생기는 확장자로 형식을 짐작한다 */
export function audioExt(url) {
  const ext = extOf(url);
  return CLOUD_AUDIO_EXT.includes(ext) ? ext : "m4a";
}
