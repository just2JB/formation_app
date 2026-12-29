/** 젤리 도우미의 뜻 찾기 단위 테스트 (Node 기본 테스트 도구). 실행: npm test */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { SPOTS, TOPICS, findTopics } from "./helperTopics.js";

const ids = (q) => findTopics(q).topics.map((one) => one.id);
const first = (q) => ids(q)[0];

describe("도우미", () => {
  test("길은 모두 아는 자리로만 되어 있다", () => {
    for (const { id, path } of TOPICS) for (const spot of path) assert.ok(spot in SPOTS, `${id}: ${spot}`);
    assert.equal(new Set(TOPICS.map((one) => one.id)).size, TOPICS.length);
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
    };
    for (const [q, id] of Object.entries(asks)) assert.ok(ids(q).includes(id), `${q} → ${ids(q)}`);
  });

  test("한 낱말만 아는 말에는 되묻는다", () => {
    for (const q of ["처음으로 돌아가기", "영상 내보내기", "사람 삭제"]) assert.equal(findTopics(q).sure, false, q);
    for (const q of ["노래 넣고 싶어요", "대형 복제", "동선 보기", "카카오 연결", "add song"]) assert.equal(findTopics(q).sure, true, q);
  });

  test("오타가 있어도 찾는다", () => {
    assert.equal(first("메트로눔"), "beat");
    assert.equal(first("구간 반벅"), "loop");
  });

  test("모르는 말은 모른다고 한다", () => {
    for (const q of ["", "  ", "?", "날씨", "점심 메뉴", "weather today"]) assert.deepEqual(ids(q), [], q);
  });
});
