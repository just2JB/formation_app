/** mp4 · mov 파일의 상자(box) 읽고 쓰기: 크기 4바이트 + 이름 4글자 + 내용. 내용이 또 상자들일 수 있다 */

/* ───────── 읽기 ───────── */

export const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
export const nameAt = (v, at) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));
export const u64 = (v, at) => v.getUint32(at) * 2 ** 32 + v.getUint32(at + 4);
export const i64 = (v, at) => v.getInt32(at) * 2 ** 32 + v.getUint32(at + 4);

/** 이 안의 상자들: { name, from: 상자 시작, at: 내용 시작, end } */
export function boxesIn(v, from, to) {
  const found = [];
  let at = from;
  while (at + 8 <= to) {
    const small = v.getUint32(at);
    const long = small === 1 && at + 16 <= to;
    const size = long ? u64(v, at + 8) : small === 0 ? to - at : small;
    const head = long ? 16 : 8;
    if (size < head || at + size > to) break;
    found.push({ name: nameAt(v, at + 4), from: at, at: at + head, end: at + size });
    at += size;
  }
  return found;
}

/** 이 상자를 머리까지 그대로 */
export const wholeOf = (v, box) => new Uint8Array(v.buffer, v.byteOffset + box.from, box.end - box.from);

/** 안쪽 상자 찾아 들어가기: inside(v, box, "mdia", "mdhd") */
export function inside(v, box, ...names) {
  let now = box;
  for (const name of names) {
    now = now && boxesIn(v, now.at, now.end).find((b) => b.name === name);
  }
  return now ?? null;
}

/** mvhd · mdhd 에 적힌 1초의 눈금 수 */
export const timescaleOf = (v, box) => (box ? v.getUint32(box.at + (v.getUint8(box.at) === 1 ? 20 : 12)) : 0);

/* ───────── 쓰기 ───────── */

/** 수가 아주 많을 수 있는 표 (펼쳐 넘기면 넘친다) */
export function list32(numbers) {
  const out = new Uint8Array(numbers.length * 4);
  const v = viewOf(out);
  numbers.forEach((n, i) => v.setUint32(i * 4, n));
  return out;
}
export const u32 = (...numbers) => list32(numbers);
export function u16(...numbers) {
  const out = new Uint8Array(numbers.length * 2);
  const v = viewOf(out);
  numbers.forEach((n, i) => v.setUint16(i * 2, n));
  return out;
}
export const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
export function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
export const box = (name, ...parts) => {
  const body = join(parts);
  return join([u32(body.length + 8), text(name), body]);
};

/* ───────── 오래 걸리는 파일 ───────── */

/** 이만큼(ms) 일하면 화면에 차례를 넘긴다 */
export const SLICE_MS = 8;
export const breathe = () => new Promise((r) => setTimeout(r, 0));
