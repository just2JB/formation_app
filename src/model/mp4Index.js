import { SLICE_MS, box, boxesIn, breathe, i64, inside, join, list32, nameAt, text, timescaleOf, u32, u64, viewOf, wholeOf } from "./mp4Box.js";

/**
 * mp4 · mov 의 차례표(moov). 그림과 소리가 파일의 어디에 몇 초짜리로 있는지 적혀 있다.
 * 화면 녹화나 내려받은 영상 가운데에는 앞에 빈 차례표만 두고, 자리를 조각마다(moof) 적은 파일이 있다 (fragmented mp4).
 * 그런 파일은 조각에 적힌 것을 모아 온전한 차례표를 만든다.
 */

/** 이보다 크거나 많으면 망가진 파일로 본다 (표본은 소리 하루치가 약 400만 개) */
const TABLE_MAX = 64 * 1024 * 1024;
const SAMPLES_MAX = 5_000_000;
const NONE = new Uint8Array(0);
/** 64비트 수를 32비트 둘로 */
const wide = (n) => [Math.floor(n / 2 ** 32), n];

/**
 * 조각난 파일에 차례표를 붙여 보통 mp4 로 바꾼다. 안드로이드의 재생기는 조각난 파일의 길이를 모르고, 자리를 옮기면 처음으로 돌아간다.
 * 그림과 소리는 건드리지 않는다.
 * @param {(at: number, length: number) => Uint8Array | Promise<Uint8Array>} read
 * @param {(at: number, bytes: Uint8Array) => void | Promise<void>} write
 * @param {number} size 파일 크기
 * @returns {Promise<boolean>} 붙였는지. 붙일 것이 없거나 모르는 모양이면 파일에 손대지 않는다
 */
export async function addIndex(read, write, size) {
  const table = await movieTable(read, size);
  if (!table?.made) return false;
  // 쓰다가 멈춰도 있던 대로 틀 수 있게, 끝에 다 적은 뒤에 이름을 붙인다
  const next = table.bytes;
  next.set(text("free"), 4);
  await write(size, next);
  await write(size + 4, text("moov"));
  // 앞의 빈 차례표부터 파일 끝까지를 상자 하나로 묶는다: 조각의 머리말이 모두 그 안으로 들어가 보이지 않는다
  const length = size - table.at;
  await write(table.at, join(length > 0xffffffff ? [u32(1), text("mdat"), u32(...wide(length))] : [u32(length), text("mdat")]));
  return true;
}

/**
 * 파일의 차례표. 조각난 파일이면 온전한 것으로 만들어 준다.
 * @returns {Promise<{ bytes: Uint8Array, at: number, made: boolean } | null>} at: 파일에 있는 자리 · made: 새로 만들었는지. 찾지 못하면 null
 */
export async function movieTable(read, size) {
  const { moov, moofs } = await topBoxes(read, size);
  if (!moov) return null;
  const take = async ({ from, end }) => {
    if (end - from > TABLE_MAX) throw new Error("mp4: table too big");
    return read(from, end - from);
  };
  const bytes = await take(moov);
  if (bytes.length < moov.end - moov.from) return null;
  const old = { bytes, at: moov.from, made: false };
  if (moofs.length === 0) return old;

  const v = viewOf(bytes);
  const outer = boxesIn(v, 0, bytes.length)[0];
  const tracks = tracksOf(v, outer);
  if (!tracks) return old;
  let since = Date.now();
  for (const moof of moofs) {
    collect(viewOf(await take(moof)), moof.from, tracks, size);
    if (Date.now() - since > SLICE_MS) {
      await breathe();
      since = Date.now();
    }
  }
  const used = [...tracks.values()].filter(({ sizes }) => sizes.length > 0);
  return used.length > 0 ? { ...old, bytes: moovOf(v, outer, used), made: true } : old;
}

/** 맨 바깥의 상자를 따라가며 차례표와 조각의 머리말을 찾는다. mp4 가 아니면 바로 멈춘다 */
async function topBoxes(read, size) {
  let moov = null;
  const moofs = [];
  let since = Date.now();
  let at = 0;
  while (at + 8 <= size) {
    const bytes = await read(at, Math.min(16, size - at));
    if (bytes.length < 8) break;
    const v = viewOf(bytes);
    const small = v.getUint32(0);
    const name = nameAt(v, 4);
    const length = small === 1 && bytes.length >= 16 ? u64(v, 8) : small === 0 ? size - at : small;
    if (length < 8 || !/^[\w ©-]{4}$/.test(name)) break;
    const one = { from: at, end: at + length };
    if (name === "moov") moov ??= one;
    else if (name === "moof") moofs.push(one);
    at += length;
    if (Date.now() - since > SLICE_MS) {
      await breathe();
      since = Date.now();
    }
  }
  return { moov, moofs };
}

/* ───────── 조각마다 적힌 것 모으기 ───────── */

/** 트랙 번호 → 모아 담을 표. 앞부분만 보통 mp4 처럼 적어 둔 파일은 다루지 않는다 (null) */
function tracksOf(v, moov) {
  const basics = boxesIn(v, moov.at, moov.end)
    .filter(({ name }) => name === "mvex")
    .flatMap((mvex) => boxesIn(v, mvex.at, mvex.end))
    .filter(({ name }) => name === "trex");
  const tracks = new Map();
  for (const trak of boxesIn(v, moov.at, moov.end).filter(({ name }) => name === "trak")) {
    const tkhd = inside(v, trak, "tkhd");
    const mdia = inside(v, trak, "mdia");
    const hdlr = inside(v, mdia, "hdlr");
    const timescale = timescaleOf(v, inside(v, mdia, "mdhd"));
    const stsz = inside(v, mdia, "minf", "stbl", "stsz");
    if (!tkhd || !hdlr || !timescale || (stsz && v.getUint32(stsz.at + 8) > 0)) return null;
    const id = v.getUint32(tkhd.at + (v.getUint8(tkhd.at) === 1 ? 20 : 12));
    const trex = basics.find((b) => v.getUint32(b.at + 4) === id);
    const basic = (k) => (trex ? v.getUint32(trex.at + 8 + k * 4) : 0);
    tracks.set(id, {
      trak,
      timescale,
      video: nameAt(v, hdlr.at + 8) === "vide",
      /** 조각에 따로 적지 않았을 때의 값 */
      basic: { kind: basic(0) || 1, span: basic(1), size: basic(2), flags: basic(3) },
      /** 첫 표본의 시각 · 그 뒤로 이어진 길이 (눈금) */
      begin: 0,
      ticks: 0,
      /** 표본마다: 크기 · 길이 · 보이는 때가 늦는 만큼 */
      sizes: [],
      spans: [],
      delays: [],
      /** 혼자서도 그려지는 표본의 번호 (1부터) */
      keys: [],
      /** 파일에 붙어 있는 표본들의 묶음 */
      chunks: [],
    });
  }
  return tracks;
}

const NOT_KEY = 0x10000;

/** 조각 하나(moof). at: 이 조각의 파일 안 자리 */
function collect(v, at, tracks, size) {
  const moof = boxesIn(v, 0, v.byteLength)[0];
  // 찍다가 끊겨 머리말이 다 적히지 않았다
  if (!moof) return;
  let data = at;
  for (const traf of boxesIn(v, moof.at, moof.end).filter(({ name }) => name === "traf")) {
    const tfhd = inside(v, traf, "tfhd");
    const track = tfhd && tracks.get(v.getUint32(tfhd.at + 4));
    if (!track) continue;
    const has = v.getUint32(tfhd.at);
    let p = tfhd.at + 8;
    const next = (bit, other) => {
      if (!(has & bit)) return other;
      p += 4;
      return v.getUint32(p - 4);
    };
    // 자리를 재는 기준: 적혀 있으면 그곳, 아니면 이 조각의 처음 (옛 방식은 앞 트랙의 자료가 끝난 곳)
    let base = has & 0x20000 ? at : data;
    if (has & 1) {
      base = u64(v, p);
      p += 8;
    }
    const kind = next(2, track.basic.kind);
    const span = next(8, track.basic.span);
    const bytes = next(0x10, track.basic.size);
    const flags = next(0x20, track.basic.flags);

    const tfdt = inside(v, traf, "tfdt");
    if (tfdt) startAt(track, v.getUint8(tfdt.at) === 1 ? u64(v, tfdt.at + 4) : v.getUint32(tfdt.at + 4));
    data = base;
    for (const trun of boxesIn(v, traf.at, traf.end).filter(({ name }) => name === "trun")) {
      data = addRun(v, trun, track, { base, data, kind, span, bytes, flags }, size);
    }
  }
}

/** 이 조각이 시작하는 때에 맞춰 앞 표본들의 길이를 늘이거나 줄인다 */
function startAt(track, ticks) {
  const { spans } = track;
  if (spans.length === 0) {
    track.begin = ticks;
    return;
  }
  let gap = ticks - track.begin - track.ticks;
  for (let i = spans.length - 1; gap !== 0 && i >= 0; i -= 1) {
    const span = Math.max(0, spans[i] + gap);
    gap -= span - spans[i];
    track.ticks += span - spans[i];
    spans[i] = span;
  }
}

/** 붙어 있는 표본들(trun). 자료가 끝난 자리를 돌려준다 */
function addRun(v, trun, track, usual, size) {
  const has = v.getUint32(trun.at);
  const count = v.getUint32(trun.at + 4);
  if (track.sizes.length + count > SAMPLES_MAX) throw new Error("mp4: too many samples");
  let p = trun.at + 8;
  const take = (bit, other) => {
    if (!(has & bit)) return other;
    p += 4;
    return v.getUint32(p - 4);
  };
  const from = has & 1 ? usual.base + (take(1, 0) | 0) : usual.data;
  const first = take(4, usual.flags);
  let at = from;
  let many = 0;
  for (; many < count; many += 1) {
    const span = take(0x100, usual.span);
    const bytes = take(0x200, usual.bytes);
    const flags = take(0x400, many === 0 ? first : usual.flags);
    const delay = take(0x800, 0) | 0;
    // 찍다가 끊긴 파일은 끝의 자료가 없다
    if (at + bytes > size) break;
    at += bytes;
    track.sizes.push(bytes);
    track.spans.push(span);
    track.delays.push(delay);
    track.ticks += span;
    if (!(flags & NOT_KEY)) track.keys.push(track.sizes.length);
  }
  if (many > 0) track.chunks.push({ at: from, many, kind: usual.kind });
  return at;
}

/* ───────── 새 차례표 ───────── */

/** 안쪽 상자만 바꿔 다시 만든다. swap 이 아무것도 돌려주지 않은 상자는 그대로 둔다 */
const remake = (v, outer, swap) => box(outer.name, ...boxesIn(v, outer.at, outer.end).map((one) => swap(one) ?? wholeOf(v, one)));

/** 길이를 적은 칸만 바꾼다. at0 · at1: 0판과 1판에서 그 칸의 자리 */
function timed(v, one, at0, at1, ticks) {
  const out = wholeOf(v, one).slice();
  const w = viewOf(out);
  const body = one.at - one.from;
  if (v.getUint8(one.at) === 1) wide(ticks).forEach((n, i) => w.setUint32(body + at1 + i * 4, n));
  // 칸이 모자라면 "모름" 으로
  else w.setUint32(body + at0, Math.min(ticks, 0xffffffff));
  return out;
}

function moovOf(v, moov, tracks) {
  const scale = timescaleOf(v, inside(v, moov, "mvhd")) || 1000;
  const starts = tracks.map((track) => startOf(v, track, scale));
  // 긴 영상에서 잘라 낸 파일은 모든 트랙이 늦게 시작하기도 한다. 비어 있는 앞부분은 없앤다
  const zero = Math.max(0, Math.min(...starts));
  let longest = 0;
  const traks = new Map(
    tracks.map((track, i) => {
      const { edts, lasts } = shownOf(track, starts[i] - zero, scale);
      longest = Math.max(longest, lasts);
      return [track.trak.from, trakOf(v, track, edts, lasts)];
    }),
  );
  return remake(v, moov, (one) => {
    if (one.name === "mvhd") return timed(v, one, 16, 24, longest);
    if (one.name === "trak") return traks.get(one.from) ?? NONE;
    return one.name === "mvex" ? NONE : undefined;
  });
}

/** 첫 표본이 놓이는 때(초). 앞의 차례표에 비워 두는 시간이나 건너뛰는 만큼이 적혀 있기도 하다 */
function startOf(v, track, scale) {
  const elst = inside(v, track.trak, "edts", "elst");
  const long = elst && v.getUint8(elst.at) === 1;
  let empty = 0;
  for (let k = 0; elst && k < v.getUint32(elst.at + 4); k += 1) {
    const at = elst.at + 8 + k * (long ? 20 : 12);
    const from = long ? i64(v, at + 8) : v.getInt32(at + 4);
    // 0보다 작으면 비워 두는 시간이다
    if (from >= 0) return empty / scale + (track.begin - from) / track.timescale;
    empty += long ? u64(v, at) : v.getUint32(at);
  }
  return empty / scale + track.begin / track.timescale;
}

/** 언제부터 어디를 보일지. late: 늦게 시작하는 만큼(초), 0보다 작으면 앞을 그만큼 건너뛴다. lasts: 끝나는 때 (영화 눈금) */
function shownOf({ timescale, spans, delays }, late, scale) {
  let at = 0;
  let end = 0;
  spans.forEach((span, i) => {
    end = Math.max(end, at + delays[i] + span);
    at += span;
  });
  const empty = Math.max(0, Math.round(late * scale));
  const skip = Math.max(0, Math.round(-late * timescale));
  const rest = Math.round(((end - skip) / timescale) * scale);
  const lasts = empty + rest;
  // 처음부터 그대로 보이면 적지 않는다
  if (empty === 0 && skip === 0) return { edts: NONE, lasts };
  const edits = [...(empty > 0 ? [...wide(empty), ...wide(-1), 0x10000] : []), ...wide(rest), ...wide(skip), 0x10000];
  return { edts: box("edts", box("elst", u32(0x1000000, edits.length / 5), list32(edits))), lasts };
}

function trakOf(v, track, edts, lasts) {
  return remake(v, track.trak, (one) => {
    if (one.name === "tkhd") return join([timed(v, one, 20, 28, lasts), edts]);
    if (one.name === "edts") return NONE;
    if (one.name !== "mdia") return undefined;
    return remake(v, one, (part) => {
      if (part.name === "mdhd") return timed(v, part, 16, 24, track.ticks);
      if (part.name !== "minf") return undefined;
      return remake(v, part, (leaf) => (leaf.name === "stbl" ? stblOf(v, leaf, track) : undefined));
    });
  });
}

/** 같은 값이 이어지면 [몇 번, 값] 하나로 */
function runsOf(values) {
  const runs = [];
  for (const value of values) {
    if (runs.length > 0 && runs[runs.length - 1] === value) runs[runs.length - 2] += 1;
    else runs.push(1, value);
  }
  return runs;
}

function stblOf(v, stbl, { video, sizes, spans, delays, keys, chunks }) {
  const spanRuns = runsOf(spans);
  const delayRuns = runsOf(delays);
  /** [몇 번째 묶음부터, 묶음에 든 표본 수, 설명 번호] */
  const layout = [];
  chunks.forEach(({ many, kind }, i) => {
    if (i === 0 || chunks[i - 1].many !== many || chunks[i - 1].kind !== kind) layout.push(i + 1, many, kind);
  });
  const far = chunks.some(({ at }) => at > 0xffffffff);
  return box(
    "stbl",
    wholeOf(v, inside(v, stbl, "stsd")),
    box("stts", u32(0, spanRuns.length / 2), list32(spanRuns)),
    delays.some(Boolean) ? box("ctts", u32(delays.some((n) => n < 0) ? 0x1000000 : 0, delayRuns.length / 2), list32(delayRuns)) : NONE,
    // 모두 혼자서도 그려지면 적지 않는다
    video && keys.length < sizes.length ? box("stss", u32(0, keys.length), list32(keys)) : NONE,
    box("stsc", u32(0, layout.length / 3), list32(layout)),
    box("stsz", u32(0, 0, sizes.length), list32(sizes)),
    far
      ? box("co64", u32(0, chunks.length), list32(chunks.flatMap(({ at }) => wide(at))))
      : box("stco", u32(0, chunks.length), list32(chunks.map(({ at }) => at))),
  );
}
