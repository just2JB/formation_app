/**
 * 젤리 도우미가 아는 것: 기능마다 비슷한 말과, 그 버튼까지 가는 길. 뜻은 기기 안에서만 찾는다.
 * 길은 화면에 놓인 자리(SPOTS)의 이름이다. 지금 화면에서 가장 뒤의 자리부터 이어서 안내한다.
 */
import { k } from "./i18n.js";

/** @typedef {import("./i18n.js").Words} Words */
/** @typedef {"home" | "player" | "settings" | "editor"} Place */
/** @typedef {keyof typeof SPOTS} SpotName */
/** @typedef {{ id: string, name: Words, place: Place, path: SpotName[], words: string }} Topic */

/** 안내할 수 있는 자리와 부르는 이름 */
export const SPOTS = {
  "tab-home": k("대형#탭"),
  "tab-player": k("플레이어"),
  "tab-settings": k("설정"),
  "tab-device": k("기기"),
  doc: k("대형 열기"),
  "new-doc": k("새 대형"),
  "player-add": k("추가"),
  account: k("로그인"),
  logins: k("로그인 방법"),
  language: k("언어"),
  jelly: k("도우미"),
  practice: k("사용법 연습"),
  "to-edit": k("편집"),
  sound: k("음원 · 옵션"),
  "load-audio": k("음원"),
  "opt-rate": k("배속"),
  "opt-loop": k("구간 반복"),
  "opt-count": k("시작 카운트"),
  "opt-sync": k("소리 싱크"),
  beat: k("박자 카운트"),
  share: k("내보내기"),
  "save-image": k("이미지 저장"),
  "save-file": k("데이터 파일"),
  people: k("인원"),
  "add-dancer": k("댄서 추가"),
  "dancer-row": k("이름 · 색"),
  stage: k("무대 설정"),
  "stage-size": k("크기"),
  "stage-grid": k("격자"),
  "stage-marks": k("마킹 · 사물"),
  view3d: k("3D 보기"),
  ghost: k("이전 대형"),
  next: k("다음 대형"),
  snap: k("칸에 맞추기"),
  multi: k("다중 선택"),
  memo: k("메모"),
  video: k("영상"),
  full: k("무대 전체 보기"),
  undo: k("되돌리기"),
  backup: k("백업 · 되돌리기"),
  add: k("대형 추가"),
  card: k("대형 카드 꾹 누르기"),
  copy: k("지금 대형 복제"),
  play: k("재생"),
};

/** @type {SpotName[]} */
const TO_DOC = ["tab-home", "tab-device", "doc"];

/** @param {string} id @param {Words} name @param {SpotName[]} own @param {string} words @returns {Topic} */
const inEditor = (id, name, own, words) => ({ id, name, place: "editor", path: [...TO_DOC, "to-edit", ...own], words });

/** @type {Topic[]} */
/* eslint-disable formplay/words -- 비슷한 말은 화면에 보이지 않는다 */
export const TOPICS = [
  inEditor("music", k("음악 넣기"), ["sound", "load-audio"], "음악 노래 음원 소리파일 mp3 곡 브금 bgm music song audio sound track"),
  inEditor("rate", k("배속"), ["sound", "opt-rate"], "배속 속도 느리게 빠르게 천천히 템포느리게 speed slow fast rate"),
  inEditor("loop", k("구간 반복"), ["sound", "opt-loop"], "구간반복 반복 루프 되풀이 특정부분 loop repeat"),
  inEditor("count", k("시작 카운트"), ["sound", "opt-count"], "시작카운트 카운트다운 재생전 몇초뒤 준비시간 countdown countin"),
  inEditor("sync", k("소리 싱크"), ["sound", "opt-sync"], "싱크 소리밀림 밀려 안맞아 블루투스 이어폰 늦게들려 늦어 sync bluetooth delay latency late lag"),
  inEditor("beat", k("박자 카운트"), ["beat"], "박자 비트 메트로놈 bpm 원투쓰리 카운트 beat metronome tempo"),
  inEditor("image", k("이미지로 저장"), ["share", "save-image"], "이미지 사진 정리표 캡처 그림 저장 인쇄 공유 보내기 image picture photo print save share"),
  inEditor("file", k("파일로 내보내기"), ["share", "save-file"], "파일 데이터 내보내기 공유 다른팀 보내기 저장 export file data send share"),
  inEditor("people", k("사람 추가"), ["people", "add-dancer"], "사람 인원 댄서 멤버 추가 명더 people dancer member person"),
  inEditor("names", k("이름 · 색 바꾸기"), ["people", "dancer-row"], "이름 색 색깔 컬러 댄서이름 댄서색 인원이름 인원색 사람이름 사람색 name rename color colour"),
  inEditor("formation", k("대형 추가"), ["add"], "대형추가 다음대형만들기 복제 프리셋 모양 formation duplicate preset"),
  inEditor("card", k("대형 이름 · 길이 · 삭제"), ["card"], "대형이름 대형길이 대형시간 길이 시간늘리기 시간줄이기 대형삭제 대형지우기 삭제 지우기 대형순서 순서 formation duration length delete reorder order"),
  inEditor("size", k("무대 크기"), ["stage", "stage-size"], "무대 크기 사이즈 가로 세로 넓이 연습실 stage size width"),
  inEditor("grid", k("격자"), ["stage", "stage-grid"], "격자 칸 간격 눈금 발발 grid spacing"),
  inEditor("marks", k("마킹 · 사물"), ["stage", "stage-marks"], "마킹 사물 테이프 소품 큐브 계단 mark tape prop cube stairs"),
  inEditor("3d", k("3D 보기"), ["view3d"], "3d 입체 삼차원 쓰리디"),
  inEditor("ghost", k("이전 대형 보기"), ["ghost"], "이전대형 전대형 지난 겹쳐 previous before"),
  inEditor("path", k("이동 경로 보기"), ["next"], "다음대형 이동경로 동선 화살표 경로 path route arrow next"),
  inEditor("snap", k("칸에 맞추기"), ["snap"], "칸맞추기 칸에맞추기 스냅 딱맞게 정확히 snap align"),
  inEditor("multi", k("다중 선택"), ["multi"], "다중선택 여러명 한꺼번에 여럿 같이옮기기 select multiple"),
  inEditor("memo", k("메모"), ["memo"], "메모 노트 글 적기 설명 note memo"),
  inEditor("video", k("영상 넣기"), ["video"], "영상 비디오 동영상 안무영상 video movie"),
  inEditor("full", k("크게 보기"), ["full"], "전체보기 크게 전체화면 꽉차게 fullscreen bigger large"),
  inEditor("undo", k("되돌리기"), ["undo"], "되돌리기 취소 실수 뒤로돌리기 언두 undo mistake"),
  inEditor("backup", k("예전 버전 찾기"), ["backup"], "백업 예전버전 복구 되살리기 날아갔어 버전 backup version restore recover"),
  inEditor("play", k("재생"), ["play"], "재생 틀기 플레이 움직이는거 play"),
  { id: "new", name: k("새 대형"), place: "home", path: ["tab-home", "tab-device", "new-doc"], words: "새대형 새로만들기 새안무 처음부터 new create project" },
  { id: "import", name: k("파일에서 가져오기"), place: "home", path: ["tab-home", "tab-device", "new-doc"], words: "가져오기 불러오기 파일열기 import open load" },
  { id: "player", name: k("플레이어에 파일 넣기"), place: "player", path: ["tab-player", "player-add"], words: "플레이어 연습영상 파일넣기 player" },
  { id: "language", name: k("언어"), place: "settings", path: ["tab-settings", "language"], words: "언어 영어 english 한국어 language korean" },
  { id: "account", name: k("로그인"), place: "settings", path: ["tab-settings", "account"], words: "로그인 계정 구글 카카오 애플 클라우드 login signin account cloud google kakao apple" },
  // 로그인하지 않았으면 로그인하는 줄을 가리킨다
  { id: "logins", name: k("로그인 방법 연결"), place: "settings", path: ["tab-settings", "logins"], words: "연결 카카오연결 구글연결 애플연결 계정연결 계정합치기 합치기 로그인추가 connect merge google kakao apple" },
  { id: "jelly", name: k("도우미 꾸미기"), place: "settings", path: ["tab-settings", "jelly"], words: "도우미 꾸미기 도우미색 캐릭터 젤리 젤리색 푸딩 테두리 끄기 없애기 helper character jelly pudding outline" },
  { id: "practice", name: k("사용법 연습"), place: "settings", path: ["tab-settings", "practice"], words: "사용법 연습 튜토리얼 처음 배우기 설명서 tutorial practice learn guide use start" },
];
/* eslint-enable formplay/words */

/** 묻는 말에서 뜻이 없는 부분 */
const JUNK =
  /어떻게|어떡해|어디서|어디에|어디|하고싶어요?|고싶어요?|싶어요?|해줘요?|하려면|려면|알려줘|버튼|바꾸기|바꿀래|보기|켜기|쓰기|넣기|넣고|넣어요?|조절|설정|하기|방법|기능|있어요?|나요|좀|하는법|할래|뭐야|에요|예요|\b(?:how|do|does|i|can|to|the|a|an|my|where|is|what|in|of|want|change|add)\b|[?!.,~\s·]/g;
/** @param {string} text */
const strip = (text) => text.toLowerCase().replace(JUNK, "");
/** 자모 두 개씩 @param {string} text */
const pairs = (text) => {
  const d = text.normalize("NFD");
  return Array.from({ length: Math.max(0, d.length - 1) }, (_, i) => d.slice(i, i + 2));
};
/** 자모가 겹치는 정도 (0~1): 오타를 알아본다 @param {string} a @param {string} b */
function alike(a, b) {
  const one = pairs(a);
  const rest = pairs(b);
  const total = one.length + rest.length;
  if (!one.length || !rest.length) return 0;
  let same = 0;
  for (const pair of one) {
    const i = rest.indexOf(pair);
    if (i < 0) continue;
    same += 1;
    rest.splice(i, 1);
  }
  return (2 * same) / total;
}

const LATIN = /^[a-z0-9]+$/;

/**
 * @param {Topic} topic @param {string} all @param {string[]} parts @param {string} name 지금 말의 이름
 * @returns {{ topic: Topic, s: number, part: number }} part: 물은 말에서 알아들은 만큼 (0~1)
 */
function score(topic, all, parts, name) {
  const named = all === strip(name);
  const words = [...new Set([strip(String(topic.name)), strip(name), ...topic.words.split(" ")])].filter(Boolean);
  // 영어는 낱말 단위로 견준다: play 가 player 에 걸리지 않게
  const hits = words.filter((word) => (LATIN.test(word) ? parts.some((part) => part === word || part === `${word}s`) : word.length > 1 && all.includes(word)));
  // "내보내기"를 알아들었으면 "보내기"는 또 세지 않는다
  const whole = hits.filter((word) => !hits.some((other) => other !== word && other.includes(word)));
  let s = named ? 3 : words.includes(all) ? 0.5 : 0;
  for (const word of whole) s += 0.9 + word.length * 0.12;
  for (const word of words) {
    if (word.length === 1 && !LATIN.test(word) && parts.some((part) => part === word || (part.length === 2 && part[0] === word))) s += 0.8;
  }
  let near = 0;
  let known = whole.reduce((sum, word) => sum + word.length, 0) / all.length;
  for (const word of words) {
    if (word.length === 1 || hits.includes(word)) continue;
    for (const part of [...parts, all]) {
      const same = alike(part, word);
      if (same <= 0.55) continue;
      near = Math.max(near, same);
      known = Math.max(known, (same * part.length) / all.length);
    }
  }
  return { topic, s: Math.max(s, near * 0.95), part: named ? 1 : known };
}

/**
 * 물은 말에 맞는 기능. sure: 하나로 정해도 되는지 (아니면 "혹시 이거예요?" 라고 묻는다)
 * @param {string} question @param {(words: Words) => string} [read] 이름을 지금 말로 @returns {{ sure: boolean, topics: Topic[] }}
 */
export function findTopics(question, read = String) {
  const all = strip(question);
  const parts = question.trim().toLowerCase().replace(/[?!.,~·]/g, " ").split(/\s+/).map(strip).filter(Boolean);
  // "3D로"처럼 토씨가 붙은 영어
  for (const part of [...parts]) for (const latin of part.match(/[a-z0-9]+/g) ?? []) if (latin !== part) parts.push(latin);
  if (!all) return { sure: false, topics: [] };
  const scored = TOPICS.map((topic) => score(topic, all, parts, read(topic.name)))
    .filter(({ s }) => s > 0.5)
    .sort((a, b) => b.s - a.s);
  // 뚜렷이 맞는 것이 있으면 글자만 조금 닮은 것은 뺀다
  const found = scored.filter(({ s }) => s >= scored[0].s * 0.6);
  if (!found.length) return { sure: false, topics: [] };
  // 한 낱말만 알아듣고 나머지를 모르면 되묻는다
  const sure = found[0].s >= 0.8 && found[0].part >= 0.5 && (!found[1] || found[0].s - found[1].s > 0.28);
  return { sure, topics: found.slice(0, sure ? 1 : 3).map(({ topic }) => topic) };
}
