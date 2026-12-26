import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { box, boxesIn, i64, inside, join, list32, text, u16, u32, u64, viewOf } from "./mp4Box.js";
import { addIndex, movieTable } from "./mp4Index.js";
import { extractSound } from "./videoSound.js";

/* 작은 조각난 mp4 를 직접 만들어 확인한다. 표본의 내용은 저마다 다른 값으로 채운다 */
const VIDEO = 1;
const SOUND = 2;
const FPS_SCALE = 3000;
const RATE = 44100;
const NONE = new Uint8Array(0);
const NOT_KEY = 0x10000;

const esds = box("esds", u32(0), text("conf"));
const ENTRY = {
  [VIDEO]: box("avc1", u32(0, 1, 2, 3)),
  [SOUND]: box("mp4a", u32(0), u16(0, 1), u32(0, 0), u16(1, 16, 0, 0), u32(RATE * 65536), esds),
};
const scaleOf = (id) => (id === VIDEO ? FPS_SCALE : RATE);

/** 차례표가 빈 트랙. edits: 편집 목록 [길이, 시작, ...] · full: 표본이 이미 하나 적혀 있다 */
const trakOf = (id, { edits, full } = {}) =>
  box(
    "trak",
    box("tkhd", u32(7, 0, 0, id, 0, 0)),
    edits ? box("edts", box("elst", u32(0, edits.length / 2), list32(edits.flatMap((n, i) => (i % 2 ? [n, 0x10000] : [n]))))) : NONE,
    box(
      "mdia",
      box("mdhd", u32(0, 0, 0, scaleOf(id), 0, 0)),
      box("hdlr", u32(0, 0), text(id === VIDEO ? "vide" : "soun"), u32(0, 0, 0)),
      box(
        "minf",
        box("dinf"),
        box("stbl", box("stsd", u32(0, 1), ENTRY[id]), box("stts", u32(0, 0)), box("stsc", u32(0, 0)), box("stsz", u32(0, 0, full ? 1 : 0)), box("stco", u32(0, 0))),
      ),
    ),
  );

/** 표본 n 개. from: 채울 값의 시작 · delays: 보이는 때가 늦는 만큼 */
const run = (id, begin, n, from, { delays = [], keys = [0] } = {}) => ({
  id,
  begin,
  samples: Array.from({ length: n }, (_, i) => ({
    data: new Uint8Array(5 + ((from + i) % 4)).fill(from + i),
    span: id === VIDEO ? 100 : 1024,
    delay: delays[i] ?? 0,
    flags: id === SOUND || keys.includes(i) ? 0 : NOT_KEY,
  })),
});

/** 조각 하나: 머리말(moof)과 자료(mdat) */
function piece(runs) {
  const make = (head) => {
    let at = head + 8;
    return box(
      "moof",
      box("mfhd", u32(0, 1)),
      ...runs.map(({ id, begin, samples }) => {
        const from = at;
        at += samples.reduce((sum, { data }) => sum + data.length, 0);
        return box(
          "traf",
          box("tfhd", u32(0x20000, id)),
          box("tfdt", u32(0, begin)),
          box("trun", u32(0xf01, samples.length, from), list32(samples.flatMap(({ data, span, delay, flags }) => [span, data.length, flags, delay]))),
        );
      }),
    );
  };
  return join([make(make(0).length), box("mdat", ...runs.flatMap(({ samples }) => samples.map(({ data }) => data)))]);
}

const movie = (pieces, { video = {}, sound = {}, between = NONE } = {}) =>
  join([
    box("ftyp", text("isom"), u32(0)),
    box("moov", box("mvhd", u32(0, 0, 0, 1000, 0)), trakOf(VIDEO, video), trakOf(SOUND, sound), box("mvex", box("trex", u32(0, VIDEO, 1, 0, 0, 0)), box("trex", u32(0, SOUND, 1, 0, 0, 0)))),
    between,
    ...pieces.map(piece),
  ]);

/** 두 조각: 그림 3+2장, 소리 4+3개 */
const PIECES = [
  [run(VIDEO, 0, 3, 1, { delays: [100, 200, 0] }), run(SOUND, 0, 4, 11)],
  [run(VIDEO, 300, 2, 4, { delays: [100, 100] }), run(SOUND, 4096, 3, 15)],
];

/** 파일처럼 읽고 쓴다 */
function disk(file) {
  let bytes = file.slice();
  const writes = [];
  return {
    read: (at, length) => bytes.slice(at, at + length),
    write(at, data) {
      writes.push(at);
      if (at + data.length > bytes.length) bytes = join([bytes, new Uint8Array(at + data.length - bytes.length)]);
      bytes.set(data, at);
    },
    writes,
    now: () => bytes,
  };
}
async function indexed(file) {
  const d = disk(file);
  assert.equal(await addIndex(d.read, d.write, file.length), true);
  return d.now();
}
const names = (file) => boxesIn(viewOf(file), 0, file.length).map(({ name }) => name);

/** 온전한 차례표를 읽어 표본마다 [보이는 때(ms), 자리, 크기, 혼자 그려지는지] */
function tableOf(bytes) {
  const v = viewOf(bytes);
  const moov = boxesIn(v, 0, bytes.length).find(({ name }) => name === "moov");
  const at = (outer, ...path) => inside(v, outer, ...path);
  const rows = (b, k, head = 8) => Array.from({ length: v.getUint32(b.at + head - 4) }, (_, i) => Array.from({ length: k }, (__, j) => v.getInt32(b.at + head + (i * k + j) * 4)));
  const tracks = boxesIn(v, moov.at, moov.end)
    .filter(({ name }) => name === "trak")
    .map((trak) => {
      const id = v.getUint32(at(trak, "tkhd").at + 12);
      const stbl = at(trak, "mdia", "minf", "stbl");
      const spans = rows(at(stbl, "stts"), 2).flatMap(([n, span]) => Array(n).fill(span));
      const ctts = at(stbl, "ctts");
      const delays = ctts ? rows(ctts, 2).flatMap(([n, delay]) => Array(n).fill(delay)) : spans.map(() => 0);
      const sizes = rows(at(stbl, "stsz"), 1, 12).flat();
      const stss = at(stbl, "stss");
      const keys = stss && rows(stss, 1).flat();
      const co64 = at(stbl, "co64");
      const chunks = co64 ? Array.from({ length: v.getUint32(co64.at + 4) }, (_, i) => u64(v, co64.at + 8 + i * 8)) : rows(at(stbl, "stco"), 1).flat();
      const layout = rows(at(stbl, "stsc"), 3);
      const places = chunks.flatMap((from, c) => Array(layout.findLast(([first]) => first <= c + 1)[1]).fill([c, from]));
      const elst = at(trak, "edts", "elst");
      let shift = 0;
      for (let k = 0; elst && k < v.getUint32(elst.at + 4); k += 1) {
        const from = i64(v, elst.at + 16 + k * 20);
        shift += from < 0 ? u64(v, elst.at + 8 + k * 20) : (-from / scaleOf(id)) * 1000;
      }
      let time = 0;
      let next = 0;
      const samples = sizes.map((size, i) => {
        if (i === 0 || places[i][0] !== places[i - 1][0]) next = places[i][1];
        const row = [Math.round(shift + ((time + delays[i]) / scaleOf(id)) * 1000), next, size, !keys || keys.includes(i + 1)];
        time += spans[i];
        next += size;
        return row;
      });
      assert.equal(places.length, sizes.length);
      return { id, samples, spans, lasts: v.getUint32(at(trak, "tkhd").at + 20), ticks: v.getUint32(at(trak, "mdia", "mdhd").at + 16), edits: elst ? v.getUint32(elst.at + 4) : 0 };
    });
  return { lasts: v.getUint32(at(moov, "mvhd").at + 16), tracks, names: boxesIn(v, moov.at, moov.end).map(({ name }) => name) };
}
const timesOf = ({ samples }) => samples.map(([time]) => time);

describe("조각난 mp4 에 차례표 붙이기", () => {
  it("조각마다 적힌 것을 모은다. 그림과 소리는 제자리에 있다", async () => {
    const file = movie(PIECES);
    const out = await indexed(file);
    assert.deepEqual(names(out), ["ftyp", "mdat", "moov"]);
    const { tracks, lasts, names: inner } = tableOf(out);
    assert.deepEqual(inner, ["mvhd", "trak", "trak"]);
    tracks.forEach(({ id, samples }) => {
      const want = PIECES.flat().filter((one) => one.id === id).flatMap((one) => one.samples);
      assert.deepEqual(samples.map(([, at, size]) => [...out.slice(at, at + size)]), want.map(({ data }) => [...data]));
      assert.deepEqual(samples.map(([, at, size]) => [...file.slice(at, at + size)]), want.map(({ data }) => [...data]));
    });
    const [video, sound] = tracks;
    // 보이는 때는 늦는 만큼을 더한 것이다
    assert.deepEqual(timesOf(video), [33, 100, 67, 133, 167]);
    assert.deepEqual(video.samples.map(([, , , key]) => key), [true, false, false, true, false]);
    assert.deepEqual(timesOf(sound), [0, 1, 2, 3, 4, 5, 6].map((i) => Math.round((i * 1024 * 1000) / RATE)));
    // 길이는 마지막 장면이 끝나는 때까지
    assert.equal(video.lasts, 200);
    assert.equal(lasts, 200);
    assert.equal(sound.ticks, 7 * 1024);
    assert.deepEqual([video.edits, sound.edits], [0, 0]);
  });
  it("같은 값은 조각의 머리말에 한 번만 적어 두기도 한다", async () => {
    const data = [7, 8, 9].map((n) => new Uint8Array(6).fill(n));
    const make = (head) =>
      box(
        "moof",
        box(
          "traf",
          // 자리의 기준을 적지 않으면 이 조각의 처음부터 잰다. 한 장의 길이 100 · 크기 6 · 앞 장이 있어야 그려진다
          box("tfhd", u32(0x38, VIDEO, 100, 6, NOT_KEY)),
          // 첫 장만 혼자서도 그려진다
          box("trun", u32(0x5, 2, head + 8, 0)),
          // 자리를 적지 않으면 앞 묶음에 이어진다
          box("trun", u32(0, 1)),
        ),
      );
    const out = await indexed(join([movie([]), make(make(0).length), box("mdat", ...data)]));
    const [{ samples, spans }] = tableOf(out).tracks;
    assert.deepEqual(samples.map(([, at, size]) => [...out.slice(at, at + size)]), data.map((one) => [...one]));
    assert.deepEqual(samples.map(([, , , key]) => key), [true, false, false]);
    assert.deepEqual(spans, [100, 100, 100]);
  });
  it("붙인 파일은 보통 mp4 라서 다시 붙이지 않는다", async () => {
    const d = disk(await indexed(movie(PIECES)));
    assert.equal(await addIndex(d.read, d.write, d.now().length), false);
    assert.deepEqual(d.writes, []);
  });
  it("mp4 가 아니거나 모르는 모양이면 손대지 않는다", async () => {
    const plain = join([box("ftyp", text("isom"), u32(0)), box("moov", box("mvhd", u32(0, 0, 0, 1000, 0))), box("mdat", text("abc"))]);
    const webm = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // 앞부분만 보통 mp4 처럼 적어 둔 파일
    const half = movie(PIECES, { video: { full: true } });
    for (const file of [plain, webm, half, text("RIFF....WAVE"), new Uint8Array(0), movie([])]) {
      const d = disk(file);
      assert.equal(await addIndex(d.read, d.write, file.length), false);
      assert.deepEqual(d.writes, []);
    }
  });
  it("표본이 터무니없이 많다고 적힌 파일은 다루지 않는다", async () => {
    const broken = box("moof", box("traf", box("tfhd", u32(0x20000, VIDEO)), box("trun", u32(0, 0xffffffff))));
    const file = join([movie([]), broken]);
    const d = disk(file);
    await assert.rejects(addIndex(d.read, d.write, file.length));
    assert.deepEqual(d.writes, []);
  });
  it("찍다가 끊긴 파일: 자료가 남아 있는 데까지만 적는다", async () => {
    const file = movie(PIECES);
    // 마지막 소리 표본의 끝이 1바이트 모자란다
    const { tracks } = tableOf(await indexed(file.slice(0, file.length - 1)));
    assert.deepEqual(tracks.map(({ samples }) => samples.length), [5, 6]);
    // 둘째 조각의 머리말이 다 적히지 않았다
    const second = file.length - piece(PIECES[1]).length;
    const cut = tableOf(await indexed(file.slice(0, second + 20)));
    assert.deepEqual(cut.tracks.map(({ samples }) => samples.length), [3, 4]);
  });
  it("조각 사이가 비거나 겹치면 앞 표본의 길이로 맞춘다", async () => {
    const gap = tableOf(await indexed(movie([[run(VIDEO, 0, 3, 1)], [run(VIDEO, 450, 2, 4)]])));
    assert.deepEqual(gap.tracks[0].spans, [100, 100, 250, 100, 100]);
    const over = tableOf(await indexed(movie([[run(VIDEO, 0, 3, 1)], [run(VIDEO, 150, 2, 4)]])));
    assert.deepEqual(over.tracks[0].spans, [100, 50, 0, 100, 100]);
    // 표본이 없는 트랙은 뺀다
    assert.equal(gap.tracks.length, 1);
  });
  it("트랙마다 시작하는 때가 다르면 그 차이를 지킨다", async () => {
    // 그림이 0.5초 늦다
    const late = tableOf(await indexed(movie([[run(VIDEO, 1500, 2, 1), run(SOUND, 0, 2, 11)]])));
    assert.deepEqual(late.tracks.map((t) => timesOf(t)[0]), [500, 0]);
    // 긴 영상에서 잘라 낸 것: 둘 다 100초쯤에서 시작한다
    const cut = tableOf(await indexed(movie([[run(VIDEO, 300_000, 2, 1), run(SOUND, 100.25 * RATE, 2, 11)]])));
    assert.deepEqual(cut.tracks.map((t) => timesOf(t)[0]), [0, 250]);
    // 앞의 차례표에 건너뛸 만큼(소리 1024)과 비워 둘 시간(그림 0.2초)이 적혀 있다
    const edits = tableOf(await indexed(movie([[run(VIDEO, 0, 2, 1), run(SOUND, 0, 3, 11)]], { video: { edits: [200, -1, 0, 0] }, sound: { edits: [0, 1024] } })));
    assert.deepEqual(edits.tracks.map((t) => timesOf(t)[0]), [200, -23]);
    assert.equal(edits.lasts, 200 + 67);
  });
  it("4GB 가 넘는 파일", async () => {
    // 앞의 차례표와 조각 사이에 5GB 가 비어 있는 것처럼 읽는다
    const HOLE = 5 * 2 ** 30;
    const free = join([u32(1), text("free"), u32(HOLE / 2 ** 32, HOLE)]);
    const file = movie(PIECES, { between: free });
    const holeAt = names(file).indexOf("free");
    assert.equal(holeAt, -1);
    const from = file.length - PIECES.map(piece).reduce((n, p) => n + p.length, 0);
    const extra = HOLE - free.length;
    const writes = [];
    const read = (at, length) => (at >= from ? file.slice(at - extra, at - extra + length) : file.slice(at, Math.min(from, at + length)));
    assert.equal(await addIndex(read, (at, bytes) => void writes.push([at, bytes]), file.length + extra), true);
    const [[end, table], , [head, cover]] = writes;
    assert.equal(end, file.length + extra);
    table.set(text("moov"), 4);
    const { tracks } = tableOf(table);
    assert.deepEqual([...read(tracks[1].samples[6][1], tracks[1].samples[6][2])], [...PIECES[1][1].samples[2].data]);
    // 덮는 상자의 크기도 64비트로 적는다
    const v = viewOf(cover);
    assert.deepEqual([v.getUint32(0), u64(v, 8)], [1, file.length + extra - head]);
  });
  it("쓰다가 멈춰도 있던 것은 그대로다", async () => {
    const file = movie(PIECES);
    for (const stop of [0, 1, 2]) {
      const d = disk(file);
      let n = 0;
      const write = (at, bytes) => {
        if (n === stop) throw new Error("저장 공간이 모자란다");
        n += 1;
        d.write(at, bytes);
      };
      await assert.rejects(addIndex(d.read, write, file.length));
      assert.deepEqual(d.now().slice(0, file.length), file);
      // 끝에 적다 만 것은 이름이 붙기 전까지 빈 칸으로 보인다
      if (stop === 1) assert.deepEqual(names(d.now()).slice(-1), ["free"]);
    }
  });
});

describe("조각난 영상에서 소리 떼기", () => {
  const take = async (file) => {
    const parts = [];
    const result = await extractSound((at, length) => file.slice(at, at + length), file.length, (b) => void parts.push(b));
    return { ...result, all: join(parts), body: join(parts.slice(1)) };
  };
  it("차례표를 붙이지 않아도 뗀다", async () => {
    const file = movie(PIECES, { video: { edits: [0, 100] } });
    const r = await take(file);
    assert.deepEqual(r.body, join([...PIECES[0][1].samples, ...PIECES[1][1].samples].map(({ data }) => data)));
    assert.equal(r.durationMs, Math.round((7 * 1024 * 1000) / RATE));
    assert.deepEqual((await take(await indexed(file))).all, r.all);
  });
  it("소리가 늦게 시작하면 그때의 영상 위치를 알려 준다", async () => {
    const file = movie([[run(VIDEO, 0, 2, 1), run(SOUND, RATE / 2, 3, 11)]]);
    assert.equal((await take(file)).startMs, 500);
  });
  it("차례표는 파일에 적힌 자리도 알려 준다", async () => {
    const file = movie(PIECES);
    const { at, made } = await movieTable((from, length) => file.slice(from, from + length), file.length);
    assert.deepEqual([at, made], [16, true]);
  });
});
