/**
 * 영상 파일(mp4 · mov)에서 소리만 떼어 음원 파일(m4a)로 만든다.
 * 소리를 풀었다가 다시 줄이지 않고, 들어 있는 조각(AAC)을 그대로 옮겨 담는다: 빠르고 음질이 그대로다.
 * 영상은 수백 MB 일 수 있어 통째로 읽지 않고 필요한 곳만 읽는다 (읽기 · 쓰기는 부르는 쪽이 준다).
 */

/** 떼어낼 수 없는 까닭. "none": 소리가 없는 영상 · "format": 다룰 수 없는 형식 */
export class SoundError extends Error {
  constructor(reason) {
    super(`video sound: ${reason}`);
    this.reason = reason;
  }
}
const cannot = () => new SoundError("format");

/** 고른 파일이 영상인지 (종류를 알려 주지 않으면 이름으로) */
export function isVideoFile(mimeType, name = "") {
  if (mimeType && mimeType !== "application/octet-stream") return mimeType.startsWith("video/");
  return /\.(mp4|mov|m4v|3gp|webm|mkv|avi)$/i.test(name);
}

/** 떼어낸 음원의 이름 */
export const soundName = (videoName) => `${videoName.replace(/\.[a-zA-Z0-9]{2,5}$/, "") || "영상 소리"}.m4a`;

/* ───────── 상자(box) 읽기 ───────── */

const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const nameAt = (v, at) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));
const u64 = (v, at) => v.getUint32(at) * 2 ** 32 + v.getUint32(at + 4);
const i64 = (v, at) => v.getInt32(at) * 2 ** 32 + v.getUint32(at + 4);

/** 이 안의 상자들: { name, at: 내용 시작, end } */
function boxesIn(v, from, to) {
  const found = [];
  let at = from;
  while (at + 8 <= to) {
    const small = v.getUint32(at);
    const long = small === 1 && at + 16 <= to;
    const size = long ? u64(v, at + 8) : small === 0 ? to - at : small;
    const head = long ? 16 : 8;
    if (size < head || at + size > to) break;
    found.push({ name: nameAt(v, at + 4), at: at + head, end: at + size });
    at += size;
  }
  return found;
}

/** 안쪽 상자 찾아 들어가기: inside(v, box, "mdia", "mdhd") */
function inside(v, box, ...names) {
  let now = box;
  for (const name of names) {
    now = now && boxesIn(v, now.at, now.end).find((b) => b.name === name);
  }
  return now ?? null;
}

/** 차례표(moov)는 파일 앞에도 뒤에도 있을 수 있다. 그 부분만 읽어 온다 */
async function readMoov(read, size) {
  let at = 0;
  while (at + 8 <= size) {
    const bytes = await read(at, Math.min(16, size - at));
    if (bytes.length < 8) break;
    const v = viewOf(bytes);
    const small = v.getUint32(0);
    const name = nameAt(v, 4);
    const length = small === 1 && bytes.length >= 16 ? u64(v, 8) : small === 0 ? size - at : small;
    if (length < 8 || !/^[\w ©-]{4}$/.test(name)) break;
    if (name === "moov") {
      if (length > MOOV_MAX) break;
      const moov = await read(at, Math.min(length, size - at));
      if (moov.length < length) break;
      return moov;
    }
    at += length;
  }
  throw cannot();
}
const MOOV_MAX = 64 * 1024 * 1024;

/* ───────── 소리 트랙 ───────── */

const timescaleOf = (v, box) => (box ? v.getUint32(box.at + (v.getUint8(box.at) === 1 ? 20 : 12)) : 0);

/** AAC 설정(esds). mov 는 다른 상자 안에 한 번 더 싸 두기도 해서 이름으로 찾는다 */
function esdsIn(v, from, to) {
  for (let i = from; i + 12 <= to; i += 1) {
    if (v.getUint32(i + 4) !== 0x65736473) continue; // "esds"
    const size = v.getUint32(i);
    if (size >= 12 && i + size <= to) return new Uint8Array(v.buffer, v.byteOffset + i, size);
  }
  return null;
}

function soundTrack(v, trak) {
  const mdia = inside(v, trak, "mdia");
  const hdlr = inside(v, mdia, "hdlr");
  if (!hdlr || nameAt(v, hdlr.at + 8) !== "soun") return null;
  const stbl = inside(v, mdia, "minf", "stbl");
  const stsd = inside(v, stbl, "stsd");
  const entry = stsd && boxesIn(v, stsd.at + 8, stsd.end)[0];
  const tkhd = inside(v, trak, "tkhd");
  const timescale = timescaleOf(v, inside(v, mdia, "mdhd"));
  const esds = entry?.name === "mp4a" ? esdsIn(v, entry.at + 28, entry.end) : null;
  // 소리 설명의 2판(mov)은 채널 · 표본 수를 다른 자리에 적는다. 재생기는 어차피 esds 를 본다
  const plain = entry && v.getUint16(entry.at + 8) < 2;
  return {
    on: tkhd ? (v.getUint8(tkhd.at + 3) & 1) === 1 : true,
    timescale,
    esds,
    channels: (plain && v.getUint16(entry.at + 16)) || 2,
    hz: (plain && v.getUint16(entry.at + 24)) || (timescale < 65536 ? timescale : 0),
    stbl,
    edits: inside(v, trak, "edts", "elst"),
  };
}

/** 조각마다 파일에서의 자리 · 크기 · 길이 */
function samplesOf(v, stbl) {
  const box = (name) => inside(v, stbl, name);
  const stsz = box("stsz");
  const stts = box("stts");
  const stsc = box("stsc");
  const stco = box("stco");
  const co64 = box("co64");
  if (!stsz || !stts || !stsc || !(stco || co64)) throw cannot();
  const same = v.getUint32(stsz.at + 4);
  const count = v.getUint32(stsz.at + 8);
  // 조각낸 mp4(moof)는 차례표가 비어 있다
  if (count === 0) throw cannot();
  const size = new Uint32Array(count);
  for (let i = 0; i < count; i += 1) size[i] = same || v.getUint32(stsz.at + 12 + i * 4);

  const span = new Uint32Array(count);
  let i = 0;
  for (let k = 0; k < v.getUint32(stts.at + 4); k += 1) {
    const many = v.getUint32(stts.at + 8 + k * 8);
    const ticks = v.getUint32(stts.at + 12 + k * 8);
    for (let n = 0; n < many && i < count; n += 1, i += 1) span[i] = ticks;
  }

  const offset = new Float64Array(count);
  const chunks = v.getUint32((stco ?? co64).at + 4);
  const runs = v.getUint32(stsc.at + 4);
  let run = 0;
  i = 0;
  for (let c = 0; c < chunks && i < count; c += 1) {
    while (run + 1 < runs && v.getUint32(stsc.at + 8 + (run + 1) * 12) <= c + 1) run += 1;
    const many = v.getUint32(stsc.at + 12 + run * 12);
    let at = stco ? v.getUint32(stco.at + 8 + c * 4) : u64(v, co64.at + 8 + c * 8);
    for (let n = 0; n < many && i < count; n += 1, i += 1) {
      offset[i] = at;
      at += size[i];
    }
  }
  if (i < count) throw cannot();
  return { count, size, span, offset };
}

/** 잘라 낸 곳 바로 앞 조각도 하나 담는다: AAC 는 앞 조각이 있어야 온전히 풀린다 */
const LEAD = 1;

/**
 * 영상에서 보이는(들리는) 부분만 고른다. 사진 앱에서 자른 영상은 파일에 잘린 부분이 그대로 남아 있다.
 * startMs: 소리가 시작할 때의 영상 시각 · skip: 담은 조각에서 이만큼(눈금) 지나야 소리의 0초
 */
function heard(v, track, movieScale, samples) {
  const { count, span } = samples;
  let total = 0;
  for (let i = 0; i < count; i += 1) total += span[i];
  let startMs = 0;
  let edits = [];
  if (track.edits) {
    const { at } = track.edits;
    const long = v.getUint8(at) === 1;
    const step = long ? 20 : 12;
    for (let k = 0; k < v.getUint32(at + 4); k += 1) {
      const e = at + 8 + k * step;
      const lasts = (long ? u64(v, e) : v.getUint32(e)) / movieScale;
      const from = long ? i64(v, e + 8) : v.getInt32(e + 4);
      if (from >= 0) edits.push({ from, to: lasts > 0 ? Math.min(total, from + lasts * track.timescale) : total });
      else if (edits.length === 0) startMs += lasts * 1000;
    }
  }
  if (edits.length === 0) edits = [{ from: 0, to: total }];

  const picks = [];
  let skip = 0;
  let ticks = 0;
  edits.forEach(({ from, to }, k) => {
    let first = 0;
    let begin = 0;
    while (first < count - 1 && begin + span[first] <= from) {
      begin += span[first];
      first += 1;
    }
    if (k === 0) {
      for (let n = 0; n < LEAD && first > 0; n += 1) {
        first -= 1;
        begin -= span[first];
      }
      skip = from - begin;
    }
    let end = begin;
    for (let i = first; i < count && end < to; i += 1) {
      picks.push(i);
      end += span[i];
    }
    ticks += Math.max(0, to - from);
  });
  if (picks.length === 0) throw new SoundError("none");
  return { startMs, picks, skip, ticks: Math.round(ticks) };
}

/* ───────── 새 파일 ───────── */

const u32 = (...numbers) => {
  const out = new Uint8Array(numbers.length * 4);
  const v = viewOf(out);
  numbers.forEach((n, i) => v.setUint32(i * 4, n));
  return out;
};
const u16 = (...numbers) => {
  const out = new Uint8Array(numbers.length * 2);
  const v = viewOf(out);
  numbers.forEach((n, i) => v.setUint16(i * 2, n));
  return out;
};
const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
function join(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
const box = (name, ...parts) => {
  const body = join(parts);
  return join([u32(body.length + 8), text(name), body]);
};
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** 한 덩이에 담는 조각 수 (약 1초) */
const PER_CHUNK = 43;

/** 소리 조각들 앞에 붙는 머리말. 덩이들은 이 머리말 바로 뒤에 빈틈없이 이어진다 */
function headOf(track, samples, picks, skip, ticks) {
  const n = picks.length;
  const sizes = new Uint8Array(n * 4);
  const sv = viewOf(sizes);
  const runs = [];
  const chunkAt = [];
  let bytes = 0;
  let all = 0;
  picks.forEach((i, k) => {
    if (k % PER_CHUNK === 0) chunkAt.push(bytes);
    sv.setUint32(k * 4, samples.size[i]);
    bytes += samples.size[i];
    all += samples.span[i];
    const last = runs[runs.length - 1];
    if (last && last[1] === samples.span[i]) last[0] += 1;
    else runs.push([1, samples.span[i]]);
  });
  if (bytes > 0xffff0000) throw cannot();
  const rest = n % PER_CHUNK;
  const full = Math.floor(n / PER_CHUNK);
  const layout = [];
  if (full > 0) layout.push([1, PER_CHUNK, 1]);
  if (rest > 0) layout.push([full + 1, rest, 1]);

  const ftyp = box("ftyp", text("M4A "), u32(0x200), text("M4A mp42isom"));
  const build = (base) => {
    const entry = box("mp4a", u32(0), u16(0, 1), u32(0, 0), u16(track.channels, 16, 0, 0), u32(track.hz * 65536), track.esds);
    const stbl = box(
      "stbl",
      box("stsd", u32(0, 1), entry),
      box("stts", u32(0, runs.length, ...runs.flat())),
      box("stsc", u32(0, layout.length, ...layout.flat())),
      box("stsz", u32(0, 0, n), sizes),
      box("stco", u32(0, chunkAt.length), u32(...chunkAt.map((at) => base + at))),
    );
    const minf = box("minf", box("smhd", u32(0, 0)), box("dinf", box("dref", u32(0, 1), box("url ", u32(1)))), stbl);
    const mdia = box(
      "mdia",
      box("mdhd", u32(0, 0, 0, track.timescale, all), u16(0x55c4, 0)),
      box("hdlr", u32(0, 0), text("soun"), u32(0, 0, 0), new Uint8Array(1)),
      minf,
    );
    const trak = box(
      "trak",
      box("tkhd", u32(7, 0, 0, 1, 0, ticks, 0, 0), u16(0, 0, 0x100, 0), MATRIX, u32(0, 0)),
      box("edts", box("elst", u32(0, 1, ticks, Math.round(skip), 0x10000))),
      mdia,
    );
    // 영화 시계를 소리 시계와 같게 두어 길이가 반올림되지 않게
    const mvhd = box("mvhd", u32(0, 0, 0, track.timescale, ticks, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0, 2));
    return join([ftyp, box("moov", mvhd, trak), u32(bytes + 8), text("mdat")]);
  };
  // 머리말 길이는 자리 값과 상관없이 같다: 한 번 만들어 길이를 재고 제자리를 넣는다
  return build(build(0).length);
}

/** 한 번에 읽는 크기 · 이만큼(ms) 일하면 화면에 차례를 넘긴다 */
const READ_MAX = 1024 * 1024;
const SLICE_MS = 8;
const breathe = () => new Promise((r) => setTimeout(r, 0));

/**
 * @param {(at: number, length: number) => Uint8Array | Promise<Uint8Array>} read
 * @param {number} size 영상 파일 크기
 * @param {(bytes: Uint8Array) => void | Promise<void>} write 앞에서부터 차례로 불린다
 * @returns {Promise<{ startMs: number, durationMs: number }>} startMs: 음원 0초에 보일 영상 위치
 */
export async function extractSound(read, size, write) {
  const moov = await readMoov(read, size);
  const v = viewOf(moov);
  const whole = boxesIn(v, 0, moov.length)[0];
  const tracks = boxesIn(v, whole.at, whole.end)
    .filter((b) => b.name === "trak")
    .map((trak) => soundTrack(v, trak))
    .filter(Boolean);
  if (tracks.length === 0) throw new SoundError("none");
  // 새 아이폰은 공간 음향을 다른 트랙에 하나 더 담는다: 켜져 있는 AAC 를 고른다
  const usable = tracks.filter((t) => t.esds && t.stbl && t.timescale > 0);
  const track = usable.find((t) => t.on) ?? usable[0];
  if (!track) throw cannot();

  const samples = samplesOf(v, track.stbl);
  const movieScale = timescaleOf(v, inside(v, whole, "mvhd")) || track.timescale;
  const { startMs, picks, skip, ticks } = heard(v, track, movieScale, samples);
  await write(headOf(track, samples, picks, skip, ticks));

  let t0 = Date.now();
  for (let k = 0; k < picks.length; ) {
    // 붙어 있는 조각은 한 번에
    const at = samples.offset[picks[k]];
    let length = 0;
    while (k < picks.length && samples.offset[picks[k]] === at + length && (length === 0 || length + samples.size[picks[k]] <= READ_MAX)) {
      length += samples.size[picks[k]];
      k += 1;
    }
    const got = read(at, length);
    const bytes = got instanceof Uint8Array ? got : await got;
    if (bytes.length !== length) throw cannot();
    const wrote = write(bytes);
    if (wrote) await wrote;
    if (Date.now() - t0 > SLICE_MS) {
      await breathe();
      t0 = Date.now();
    }
  }
  return { startMs: Math.round(startMs), durationMs: Math.round((ticks / track.timescale) * 1000) };
}
