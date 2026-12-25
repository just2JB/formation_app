import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractSound, isVideoFile, soundName } from "./videoSound.js";

/* 작은 mp4 를 직접 만들어 확인한다: 영상 조각 사이사이에 소리 조각이 끼어 있다 */
const u32 = (...n) => n.flatMap((x) => [(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255]);
const u16 = (...n) => n.flatMap((x) => [(x >> 8) & 255, x & 255]);
const text = (s) => [...s].map((c) => c.charCodeAt(0));
const box = (name, ...parts) => {
  const body = parts.flat();
  return [...u32(body.length + 8), ...text(name), ...body];
};
const RATE = 44100;
const esds = box("esds", u32(0), [3, 4, 5, 6]);

/** 소리 조각 n 개(크기 10+i, 내용 i). 두 개씩 한 덩이, 덩이 앞마다 영상 100바이트 */
function movie({ n = 100, edits = null, entry = "mp4a", moovFirst = false, wrap = false, handler = "soun" } = {}) {
  const sizes = Array.from({ length: n }, (_, i) => 10 + (i % 5));
  const sound = (i) => Array(sizes[i]).fill(i % 251);
  const ftyp = box("ftyp", text("isom"), u32(0));
  const make = (base) => {
    const data = [];
    const chunks = [];
    for (let i = 0; i < n; i += 2) {
      data.push(...Array(100).fill(255));
      chunks.push(base + data.length);
      data.push(...sound(i), ...(i + 1 < n ? sound(i + 1) : []));
    }
    const odd = n % 2 ? [Math.ceil(n / 2), 1, 1] : [];
    const config = wrap ? box("wave", box("frma", text("mp4a")), esds) : esds;
    const stsd = box("stsd", u32(0, 1), box(entry, u32(0), u16(0, 1), u32(0, 0), u16(1, 16, 0, 0), u32(RATE * 65536), config));
    const stbl = box(
      "stbl",
      stsd,
      box("stts", u32(0, 1, n, 1024)),
      box("stsc", u32(0, odd.length ? 2 : 1, 1, 2, 1, ...odd)),
      box("stsz", u32(0, 0, n, ...sizes)),
      box("stco", u32(0, chunks.length, ...chunks)),
    );
    const trak = box(
      "trak",
      box("tkhd", u32(7, 0, 0, 1)),
      edits ? box("edts", box("elst", u32(0, edits.length, ...edits.flat()))) : [],
      box("mdia", box("mdhd", u32(0, 0, 0, RATE, n * 1024, 0)), box("hdlr", u32(0, 0), text(handler), u32(0, 0, 0)), box("minf", stbl)),
    );
    const moov = box("moov", box("mvhd", u32(0, 0, 0, 1000, 0)), trak);
    return { moov, mdat: box("mdat", data) };
  };
  const size = make(0).moov.length;
  const { moov, mdat } = make(ftyp.length + (moovFirst ? size : 0) + 8);
  return { file: Uint8Array.from([...ftyp, ...(moovFirst ? [...moov, ...mdat] : [...mdat, ...moov])]), sound };
}

async function take(file) {
  const parts = [];
  let biggest = 0;
  const result = await extractSound(
    (at, length) => {
      biggest = Math.max(biggest, length);
      return file.slice(at, at + length);
    },
    file.length,
    (b) => void parts.push(b),
  );
  return { ...result, head: parts[0], body: parts.slice(1).flatMap((p) => [...p]), out: Uint8Array.from(parts.flatMap((p) => [...p])), biggest };
}
/** 새 파일의 편집 목록에서 건너뛰는 눈금 */
const skipOf = (head) => {
  const at = String.fromCharCode(...head).indexOf("elst");
  return new DataView(Uint8Array.from(head).buffer).getInt32(at + 16);
};
const from = (sound, a, b) => Array.from({ length: b - a }, (_, i) => sound(a + i)).flat();

describe("영상에서 소리 떼기", () => {
  it("소리 조각만 차례대로 옮겨 담는다 (차례표가 앞에 있든 뒤에 있든)", async () => {
    for (const moovFirst of [false, true]) {
      const { file, sound } = movie({ n: 101, moovFirst });
      const r = await take(file);
      assert.deepEqual(r.body, from(sound, 0, 101));
      assert.equal(r.startMs, 0);
      assert.equal(r.durationMs, Math.round((101 * 1024 * 1000) / RATE));
    }
  });
  it("만든 음원을 다시 읽어도 같은 소리가 나온다", async () => {
    const { file } = movie();
    const once = await take(file);
    const twice = await take(once.out);
    assert.deepEqual(twice.out, once.out);
  });
  it("mov 처럼 설정이 한 겹 더 싸여 있어도 된다", async () => {
    const { file, sound } = movie({ wrap: true });
    assert.deepEqual((await take(file)).body, from(sound, 0, 100));
  });
  it("소리가 늦게 시작하는 영상: 음원 0초에 보일 영상 위치를 알려 준다", async () => {
    // 0.25초 비우고, 소리의 1024 눈금부터 1초
    const { file, sound } = movie({ edits: [[250, 0xffffffff, 0x10000], [1000, 1024, 0x10000]] });
    const r = await take(file);
    assert.equal(r.startMs, 250);
    assert.equal(r.durationMs, 1000);
    // 앞 조각을 하나 더 담고 그만큼 건너뛴다
    assert.deepEqual(r.body, from(sound, 0, Math.ceil((1024 + RATE) / 1024)));
    assert.equal(skipOf(r.head), 1024);
  });
  it("잘라 낸 영상: 남긴 부분만 담는다", async () => {
    const { file, sound } = movie({ edits: [[500, 20 * 1024 + 300, 0x10000]] });
    const r = await take(file);
    assert.deepEqual(r.body, from(sound, 19, Math.ceil((20 * 1024 + 300 + RATE / 2) / 1024)));
    assert.equal(skipOf(r.head), 1024 + 300);
    assert.equal(r.durationMs, 500);
  });
  it("뗄 수 없으면 까닭을 알려 준다", async () => {
    await assert.rejects(take(movie({ handler: "vide" }).file), { reason: "none" });
    await assert.rejects(take(movie({ entry: "sowt" }).file), { reason: "format" });
    await assert.rejects(take(Uint8Array.from(text("RIFF....WEBM 아닌 파일"))), { reason: "format" });
    await assert.rejects(take(new Uint8Array(0)), { reason: "format" });
    // 받다 만 파일
    const { file } = movie({ moovFirst: true });
    await assert.rejects(take(file.slice(0, file.length - 200)), { reason: "format" });
  });
});

describe("고른 파일", () => {
  it("영상인지 가린다", () => {
    assert.equal(isVideoFile("video/quicktime", "a"), true);
    assert.equal(isVideoFile("audio/mp4", "a.mp4"), false);
    assert.equal(isVideoFile(undefined, "연습.MOV"), true);
    assert.equal(isVideoFile("application/octet-stream", "연습.mp4"), true);
    assert.equal(isVideoFile(undefined, "노래.m4a"), false);
  });
  it("음원 이름", () => {
    assert.equal(soundName("연습 1.5배.mp4"), "연습 1.5배.m4a");
    assert.equal(soundName(".mov"), "영상 소리.m4a");
    assert.equal(soundName("영상"), "영상.m4a");
  });
});
