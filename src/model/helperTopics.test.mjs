/** 젤리 도우미의 뜻 찾기 단위 테스트 (Node 기본 테스트 도구). 실행: npm test */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { CLIPS } from "./helperClips.js";
import { HOW, PEOPLE_SPOTS, SPOTS, TOPICS, findTopics, suggestTopics } from "./helperTopics.js";

/** 이름을 그대로 적지 않은 자리: 무대 위의 사람들 · 목록의 두 탭 (HomeHeader 가 이어 붙인다) */
const JOINED = new Set([...PEOPLE_SPOTS, "tab-device", "tab-cloud"]);
const ids = (q) => findTopics(q).topics.map((one) => one.id);
const first = (q) => ids(q)[0];
const typing = (q) => suggestTopics(q).map((one) => one.id);

describe("도우미", () => {
  test("길은 모두 아는 자리로만 되어 있다", () => {
    for (const { id, path } of TOPICS) for (const spot of path) assert.ok(spot in SPOTS, `${id}: ${spot}`);
    assert.equal(new Set(TOPICS.map((one) => one.id)).size, TOPICS.length);
    for (const spot of [...Object.keys(HOW), ...PEOPLE_SPOTS]) assert.ok(spot in SPOTS, spot);
  });

  test("안내할 자리는 모두 화면에 적혀 있다", async () => {
    const root = new URL("../", import.meta.url);
    const files = (await readdir(root, { recursive: true })).filter((name) => /\.tsx?$/.test(name) && !/helper[\\/](helper|spots)\.ts$/.test(name));
    const code = (await Promise.all(files.map((name) => readFile(new URL(name.replaceAll("\\", "/"), root), "utf8")))).join("\n");
    // 버튼에 적은 이름: 하나 또는 띄어 쓴 여럿
    const marks = new Set([...code.matchAll(/["'`]([a-z0-9- ]+)["'`]/g)].flatMap(([, words]) => words.split(" ")));
    for (const spot of new Set(TOPICS.flatMap(({ path }) => path))) assert.ok(marks.has(spot) || JOINED.has(spot), spot);
  });

  test("모두 설명이 있고, 말풍선 두 줄에 들어간다", () => {
    for (const { id, say, clip } of TOPICS) {
      assert.ok(say.length >= 6 && say.length <= 36, `${id}: ${say}`);
      assert.ok(!/면 .*요$/.test(say), `${id}: ${say}`);
      if (clip) assert.ok(clip in CLIPS, `${id}: ${clip}`);
    }
  });

  test("이름을 그대로 적으면 그 하나를 확실하게 찾는다", () => {
    for (const { id, name } of TOPICS) {
      const { sure, topics } = findTopics(String(name));
      assert.deepEqual([sure, topics[0]?.id], [true, id], String(name));
    }
  });

  test("말하듯 물어도 찾는다", () => {
    const asks = {
      "노래 어떻게 넣어요?": "music",
      "느리게 틀고 싶어요": "rate",
      "블루투스 이어폰 소리가 늦게 들려": "sync",
      "사진으로 저장하려면": "image",
      "댄서 색깔 바꾸기": "names",
      "인원 색": "names",
      "사람 이름 바꾸고 싶어": "names",
      "무대 가로 길이": "size",
      "실수했어 취소": "undo",
      "도우미 색 바꾸고 싶어": "jelly",
      "캐릭터 바꾸기": "jelly",
      "젤리 끄기": "jelly",
      "카카오도 연결하고 싶어요": "logins",
      "계정 합치기": "logins",
      "구글로 로그인": "account",
      "튜토리얼 다시 보기": "practice",
      "how do I add a song?": "music",
      "slow down": "rate",
      "change language": "language",
      "connect google": "logins",
      "3D로 보기": "3d",
      "대형 삭제하려면": "card",
      "대형 시간 늘리기": "card",
      "파일 불러오기": "import",
      "how do I use this app": "practice",
      "sound is late": "sync",
      "3D 설정": "pose",
      "사람 선택해서 3D 설정하는 거": "pose",
      "댄서 앉히고 싶어 앉기": "pose",
      "댄서들 간격 조절": "spacing",
      "댄서 위치 바꾸기": "swap",
      "사람 위치 바꾸기": "move",
      "볼륨": "volume",
      "소리 크기": "volume",
      "꾹 눌러서 드래그 선택": "area",
      "인원 추가하는 거": "people",
      "사람 지우기": "remove",
      "대형 이름 바꾸고 싶어": "rename",
      "V자 모양": "preset",
      "처음으로 돌아가기": "rewind",
      "거울 모드": "mirror",
      "링크 공유": "link",
      "회원 탈퇴": "account",
    };
    for (const [q, id] of Object.entries(asks)) assert.ok(ids(q).includes(id), `${q} → ${ids(q)}`);
  });

  test("한 낱말만 아는 말에는 되묻는다", () => {
    for (const q of ["영상 내보내기", "댄서 위치 바꾸기"]) assert.equal(findTopics(q).sure, false, q);
    for (const q of ["노래 넣고 싶어요", "대형 복제", "동선 보기", "카카오 연결", "add song", "3D 설정", "사람 삭제"]) assert.equal(findTopics(q).sure, true, q);
  });

  test("오타가 있어도 찾는다", () => {
    assert.equal(first("메트로눔"), "metronome");
    assert.equal(first("구간 반벅"), "loop");
  });

  test("치는 동안 바로 맞는 것을 앞에 보인다", () => {
    for (const q of ["ㅂㅅ", "ㅄ", "배", "뱃", "배소", "배속", "배속을", "sp", "speed"]) assert.equal(typing(q)[0], "rate", `${q} → ${typing(q)}`);
    for (const q of ["간", "간ㄱ", "간격", "댄서 간격"]) assert.equal(typing(q)[0], "spacing", `${q} → ${typing(q)}`);
    for (const q of ["볼", "볼륨", "음량"]) assert.equal(typing(q)[0], "volume", `${q} → ${typing(q)}`);
    assert.equal(typing("앉")[0], "pose");
    assert.equal(typing("사람 선택해서 3D설정")[0], "pose");
    assert.deepEqual(typing("댄서 위치 바꾸기").slice(0, 2).sort(), ["move", "swap"]);
  });

  test("제안은 네 개까지, 겹치지 않게", () => {
    for (const q of ["대", "ㄷ", "대형", "사람", "s", "3"]) {
      const list = typing(q);
      assert.ok(list.length > 0 && list.length <= 4, q);
      assert.equal(new Set(list).size, list.length, q);
    }
    for (const q of ["", "  ", "ㅁㄴㅇㄹ", "날씨"]) assert.deepEqual(typing(q), [], q);
  });

  test("영어로 볼 때는 영어 이름으로도 찾는다", () => {
    const read = (words) => ({ "간격 조절": "Adjust spacing" })[words] ?? String(words);
    assert.equal(suggestTopics("adj", read)[0].id, "spacing");
  });

  test("모르는 말은 모른다고 한다", () => {
    for (const q of ["", "  ", "?", "날씨", "점심 메뉴", "weather today"]) assert.deepEqual(ids(q), [], q);
  });
});
