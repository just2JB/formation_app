/**
 * 젤리 도우미가 아는 것: 기능마다 비슷한 말과, 그 버튼까지 가는 길. 뜻은 기기 안에서만 찾는다.
 * 길은 화면에 놓인 자리(SPOTS)의 이름이다. 지금 화면에서 가장 뒤의 자리부터 이어서 안내한다.
 */
import { asInitials, initials, jamo } from "./hangul.js";
import { k } from "./i18n.js";

/** @typedef {import("./i18n.js").Words} Words */
/** @typedef {import("./helperClips.js").ClipId} ClipId */
/** @typedef {"home" | "player" | "settings" | "editor"} Place */
/** @typedef {keyof typeof SPOTS} SpotName */
/** @typedef {{ id: string, name: Words, say: Words, place: Place, path: SpotName[], words: string, clip?: ClipId }} Topic say: 짧은 설명 · clip: 사용법 영상 */

/** 안내할 수 있는 자리와 부르는 이름 */
export const SPOTS = {
  "tab-home": k("대형#탭"),
  "tab-player": k("플레이어"),
  "tab-settings": k("설정"),
  "tab-device": k("기기"),
  "tab-cloud": k("클라우드"),
  doc: k("대형 열기"),
  "doc-more": k("카드 메뉴"),
  "cloud-more": k("카드 메뉴"),
  "new-doc": k("새 대형"),
  upload: k("올리기"),
  trash: k("휴지통"),
  "player-add": k("추가"),
  "player-item": k("파일 열기"),
  account: k("로그인"),
  logins: k("로그인 방법"),
  language: k("언어"),
  storage: k("저장 공간"),
  jelly: k("도우미"),
  practice: k("사용법 연습"),
  clips: k("사용법 영상"),
  "to-edit": k("편집"),
  "to-play": k("재생#모드"),
  title: k("제목"),
  sound: k("음원 · 옵션"),
  "load-audio": k("음원"),
  "opt-rate": k("배속"),
  "opt-loop": k("구간 반복"),
  "opt-count": k("시작 카운트"),
  "opt-sync": k("소리 싱크"),
  beat: k("박자 카운트"),
  "beat-on": k("켜기"),
  "beat-tempo": k("템포"),
  "beat-sound": k("표시 · 소리"),
  share: k("내보내기"),
  "save-image": k("이미지 저장"),
  "save-file": k("데이터 파일"),
  people: k("인원"),
  "add-dancer": k("댄서 추가"),
  "dancer-row": k("이름 · 색"),
  center: k("센터 시간 보기"),
  stage: k("무대 설정"),
  "stage-size": k("크기"),
  "stage-grid": k("격자"),
  "stage-around": k("무대 아래 공간"),
  "stage-front": k("돌출 무대"),
  "stage-marks": k("마킹 · 사물"),
  "stage-audience": k("관객 방향"),
  "stage-delete": k("이 대형 전체 삭제"),
  view3d: k("3D 보기"),
  ghost: k("이전 대형"),
  next: k("다음 대형"),
  bend: k("동선 가운데 점"),
  snap: k("칸에 맞추기"),
  multi: k("다중 선택"),
  mirror: k("좌우 반전"),
  memo: k("메모"),
  video: k("영상"),
  full: k("무대 전체 보기"),
  zoom: k("확대"),
  undo: k("되돌리기"),
  backup: k("백업 · 되돌리기"),
  add: k("대형 추가"),
  card: k("대형 카드 꾹 누르기"),
  copy: k("지금 대형 복제"),
  preset: k("프리셋"),
  "time-zoom": k("타임라인 확대"),
  "formation-name": k("대형 이름"),
  play: k("재생"),
  rewind: k("처음으로"),
  volume: k("볼륨"),
  // 무대 위의 사람들. 고르고 나면 그 아래의 버튼이 생겨서 다음 자리로 넘어간다
  someone: k("사람 고르기"),
  pair: k("두 명 고르기"),
  crowd: k("여러 명 고르기"),
  trio: k("세 명 넘게 고르기"),
  "dancer-set": k("댄서 설정#단추"),
  pose3d: k("3D 설정"),
  "bar-spacing": k("간격"),
  "bar-swap": k("자리 바꾸기"),
  "bar-rotate": k("회전"),
  "bar-align": k("정렬"),
  "bar-preset": k("프리셋"),
  "bar-flip": k("좌우 뒤집기"),
  "bar-copy": k("위치 복사#단추"),
};

/** 버튼 이름만으로는 할 일을 알기 어려운 자리의 설명. 거쳐 가는 단계에서 보인다 @type {Partial<Record<SpotName, Words>>} */
export const HOW = {
  someone: k("무대에서 한 명 누르기"),
  pair: k("빈 곳을 꾹 누른 채 끌어 두 명 감싸기"),
  crowd: k("빈 곳을 꾹 누른 채 끌어 두 명 넘게 감싸기"),
  trio: k("빈 곳을 꾹 누른 채 끌어 세 명 넘게 감싸기"),
  "beat-on": k("켜야 바꿀 수 있는 설정"),
};

/** 무대 위의 사람들을 가리키는 자리: 몇 명이 있어야 하는지 */
export const PEOPLE = { someone: 1, pair: 2, crowd: 2, trio: 3 };
export const PEOPLE_SPOTS = /** @type {SpotName[]} */ (Object.keys(PEOPLE));

/** @type {SpotName[]} */
const TO_DOC = ["tab-home", "tab-device", "doc"];

/**
 * @param {string} id @param {Words} name @param {Words} say @param {SpotName[]} own @param {string} words @param {ClipId} [clip]
 * @returns {Topic}
 */
const inEditor = (id, name, say, own, words, clip) => ({
  id,
  name,
  say,
  place: "editor",
  // 재생 모드에만 있는 것은 편집을 거치지 않는다
  path: own[0] === "to-play" ? [...TO_DOC, ...own] : [...TO_DOC, "to-edit", ...own],
  words,
  clip,
});

/** @type {Topic[]} */
/* eslint-disable formplay/words -- 비슷한 말은 화면에 보이지 않는다 */
export const TOPICS = [
  // 소리 · 재생
  inEditor("music", k("음악 넣기"), k("기기의 음악 파일을 골라 대형에 연결"), ["sound", "load-audio"], "음악 노래 음원 소리파일 mp3 곡 브금 bgm music song audio sound track"),
  inEditor("volume", k("음량 조절"), k("누르면 조절 막대, 두 번 누르면 음소거"), ["volume"], "음량 볼륨 소리크기 소리크게 소리작게 소리키우기 소리줄이기 음소거 volume loud quiet mute"),
  inEditor("rate", k("배속"), k("0.25배에서 2배까지, 음 높이는 그대로"), ["sound", "opt-rate"], "배속 속도 느리게 빠르게 천천히 템포느리게 speed slow fast rate"),
  inEditor("loop", k("구간 반복"), k("시작과 끝을 찍어 그 사이만 되풀이"), ["sound", "opt-loop"], "구간반복 반복 루프 되풀이 특정부분 loop repeat", "loop"),
  inEditor("count", k("시작 카운트"), k("재생 전에 4초 · 8초 · 5678 세기"), ["sound", "opt-count"], "시작카운트 카운트다운 재생전 몇초뒤 준비시간 countdown countin"),
  inEditor("sync", k("소리 싱크"), k("이어폰 소리가 늦을 때 무대와 맞추기"), ["sound", "opt-sync"], "싱크 소리밀림 밀려 안맞아 블루투스 이어폰 늦게들려 늦어 sync bluetooth delay latency late lag"),
  inEditor("beat", k("박자 카운트"), k("노래의 박자를 8까지 세어 무대 위에 표시"), ["beat"], "박자 비트 원투쓰리 카운트 beat"),
  inEditor("tempo", k("템포 맞추기"), k("음원에서 자동으로 찾기, 직접 두드려 찾기"), ["beat", "beat-on", "beat-tempo"], "템포 bpm 비피엠 박맞추기 빠르기 tempo"),
  inEditor("metronome", k("메트로놈"), k("박마다 소리 내기, 메트로놈만 듣기"), ["beat", "beat-on", "beat-sound"], "메트로놈 박소리 딱딱소리 카운트표시 metronome click"),
  inEditor("play", k("재생"), k("대형에서 대형으로 움직이는 모습 보기"), ["play"], "재생 틀기 플레이 움직이는거 play"),
  inEditor("rewind", k("처음으로"), k("재생 위치를 맨 앞으로"), ["rewind"], "처음으로 맨앞으로 처음부터재생 되감기 rewind restart"),
  // 사람
  inEditor("people", k("사람 추가"), k("이름을 쉼표로 나눠 여러 명을 한꺼번에 추가"), ["people", "add-dancer"], "사람 인원 댄서 멤버 팀원 추가 명더 인원추가 사람늘리기 people dancer member person"),
  inEditor("names", k("이름 · 색 바꾸기"), k("이름이나 색 점을 눌러 그 자리에서 수정"), ["people", "dancer-row"], "이름 색 색깔 컬러 댄서이름 댄서색 인원이름 인원색 사람이름 사람색 name rename color colour"),
  inEditor("remove", k("사람 빼기"), k("이름 오른쪽의 휴지통"), ["people", "dancer-row"], "사람빼기 사람삭제 사람지우기 인원빼기 인원삭제 인원줄이기 댄서빼기 댄서삭제 댄서지우기 빼기"),
  inEditor("center", k("센터 시간"), k("맨 앞 가운데에 선 시간을 사람마다 계산"), ["people", "center"], "센터 센터시간 가운데 분량 center"),
  inEditor("move", k("사람 옮기기"), k("끌어서 이동, 여러 명을 골랐으면 함께 이동"), ["someone"], "옮기기 이동 위치바꾸기 댄서위치 댄서위치바꾸기 사람위치 사람위치바꾸기 자리옮기기 댄서옮기기 끌기 드래그 move drag position"),
  inEditor("area", k("여러 명 고르기"), k("빈 곳을 꾹 누른 채 끌어 상자로 감싸기"), ["crowd"], "여러명 여럿 한꺼번에 드래그선택 드래그 꾹눌러 선택 영역 전체선택 같이옮기기 select multiple", "select"),
  inEditor("multi", k("다중 선택"), k("한 명씩 차례로 눌러 더하기"), ["multi"], "다중선택 하나씩선택 따로따로 select multiple", "select"),
  inEditor("spacing", k("간격 조절"), k("고른 사람들 사이를 넓히거나 좁히기"), ["crowd", "bar-spacing"], "간격 댄서간격 사람간격 간격기준 중앙기준 거리 벌리기 넓히기 좁히기 모으기 spacing gap distance"),
  inEditor("swap", k("자리 바꾸기"), k("두 사람의 자리를 서로 교환"), ["pair", "bar-swap"], "자리바꾸기 자리교환 위치바꾸기 댄서위치바꾸기 사람위치바꾸기 맞바꾸기 서로 교환 swap switch"),
  inEditor("rotate", k("모양 회전"), k("고른 사람들을 모양 그대로 돌리기"), ["trio", "bar-rotate"], "회전 돌리기 시계방향 rotate turn"),
  inEditor("align", k("줄 맞추기"), k("가로 · 세로로 나란히, 간격까지 고르게"), ["crowd", "bar-align"], "정렬 줄맞추기 나란히 일렬 한줄로 align line"),
  inEditor("flip", k("좌우 · 앞뒤 뒤집기"), k("고른 사람들의 모양을 거울처럼 뒤집기"), ["crowd", "bar-flip"], "뒤집기 좌우뒤집기 앞뒤뒤집기 대칭 flip"),
  inEditor("arrange", k("고른 사람만 프리셋"), k("세 명 넘게 골라 줄 · V자 · 원으로 세우기"), ["trio", "bar-preset"], "일부만 고른사람 선택한사람"),
  inEditor("paste", k("위치 복사 · 붙여넣기"), k("다른 대형에 같은 자리로 붙여넣기"), ["someone", "bar-copy"], "위치복사 자리복사 붙여넣기 복붙 paste"),
  inEditor("pose", k("몸 높이 · 방향"), k("원을 돌려 방향, 버튼으로 서기 · 숙이기 · 앉기 · 눕기"), ["someone", "dancer-set", "pose3d"], "3d설정 높이 몸높이 방향 앉기 눕기 숙이기 서기 자세 앉은 누운 바라보는 보는방향 뒤돌기 pose sit height direction face facing", "pose"),
  // 대형
  inEditor("formation", k("대형 추가"), k("지금 대형을 복제하거나 프리셋에서 고르기"), ["add"], "대형추가 다음대형만들기 복제 formation duplicate"),
  inEditor("preset", k("프리셋"), k("줄 · V자 · 원 같은 모양으로 새 대형 만들기"), ["add", "preset"], "프리셋 템플릿 모양 브이자 원형 삼각형 피라미드 preset template shape"),
  inEditor("rename", k("대형 이름 바꾸기"), k("이름을 눌러 수정, 비우면 번호로 표시"), ["formation-name"], "대형이름 대형이름바꾸기 formation name rename"),
  inEditor("card", k("대형 길이 · 순서 · 삭제"), k("오른쪽 끝을 끌어 길이, 꾹 눌러 끌어 순서, 메뉴에서 삭제"), ["card"], "대형길이 대형시간 길이 시간늘리기 시간줄이기 대형삭제 대형지우기 삭제 지우기 대형순서 순서 formation duration length delete reorder order", "card"),
  inEditor("path", k("이동 경로 보기"), k("다음 대형으로 가는 길을 화살표로 표시"), ["next"], "다음대형 이동경로 동선 화살표 경로 path route arrow next", "curve"),
  inEditor("curve", k("동선 휘기"), k("동선 가운데의 점을 끌어 굽은 길로"), ["next", "bend"], "동선휘기 곡선 휘게 굽은 돌아가기 커브 동선바꾸기 부딪혀 부딪힘 curve bend", "curve"),
  inEditor("ghost", k("이전 대형 보기"), k("바로 앞 대형의 자리와 지나온 길"), ["ghost"], "이전대형 전대형 지난 겹쳐 previous before"),
  inEditor("memo", k("메모"), k("대형마다 남기는 글, 재생 중에도 표시"), ["memo"], "메모 노트 글 적기 설명 note memo"),
  inEditor("doctitle", k("제목 바꾸기"), k("위쪽의 제목을 눌러 수정"), ["title"], "제목 제목바꾸기 파일이름 안무이름 title"),
  // 무대 · 보기
  inEditor("size", k("무대 크기"), k("무대의 가로와 세로 칸 수"), ["stage", "stage-size"], "무대 크기 사이즈 가로 세로 넓이 연습실 stage size width"),
  inEditor("grid", k("격자"), k("한 칸의 길이, 발 간격에 맞춘 값도 선택"), ["stage", "stage-grid"], "격자 칸 눈금 발발 grid"),
  inEditor("around", k("무대 아래 공간"), k("무대 앞 · 뒤 · 옆 바닥에 사람을 둘 자리"), ["stage", "stage-around"], "무대아래 무대밖 대기 퇴장 등장 백스테이지 offstage wing"),
  inEditor("front", k("돌출 무대"), k("앞으로 튀어나온 무대의 폭과 깊이"), ["stage", "stage-front"], "돌출 돌출무대 런웨이 t자무대 thrust runway"),
  inEditor("marks", k("마킹 · 사물"), k("바닥 테이프 · 큐브 · 계단을 무대에 놓기"), ["stage", "stage-marks"], "마킹 사물 테이프 소품 큐브 계단 mark tape prop cube stairs"),
  inEditor("audience", k("관객 방향"), k("관객을 화면 아래나 위에 두기"), ["stage", "stage-audience"], "관객 관객위로 관객방향 객석 앞뒤바꾸기 audience"),
  inEditor("delete", k("이 대형 전체 삭제"), k("안무 하나를 통째로 삭제"), ["stage", "stage-delete"], "전체삭제 안무삭제 통째로"),
  inEditor("3d", k("3D 보기"), k("무대를 입체로, 빈 곳을 끌어 돌려 보기"), ["view3d"], "3d 입체 삼차원 쓰리디", "pose"),
  inEditor("mirror", k("좌우 반전"), k("거울을 보는 것처럼 좌우를 바꿔 보기"), ["to-play", "mirror"], "반전 좌우반전 거울 거울모드 mirror"),
  inEditor("snap", k("칸에 맞추기"), k("옮긴 사람을 격자 칸에 맞춰 세우기"), ["snap"], "칸맞추기 칸에맞추기 스냅 딱맞게 정확히 snap"),
  inEditor("full", k("크게 보기"), k("무대만 화면 가득"), ["full"], "전체보기 크게 전체화면 꽉차게 fullscreen bigger large"),
  inEditor("zoom", k("무대 확대 · 축소"), k("두 손가락으로 벌리기, − · + 버튼"), ["zoom"], "확대 축소 줌 가까이 멀리 zoom"),
  inEditor("timezoom", k("타임라인 확대 · 축소"), k("대형 카드를 넓게 또는 좁게"), ["time-zoom"], "타임라인 타임라인확대 카드넓게 timeline"),
  inEditor("video", k("영상 넣기"), k("안무 영상을 무대 옆이나 위에 띄워 함께 재생"), ["video"], "영상 비디오 동영상 안무영상 영상위치 영상크기 video movie"),
  // 저장
  inEditor("undo", k("되돌리기"), k("방금 한 편집 취소"), ["undo"], "되돌리기 취소 실수 뒤로돌리기 언두 undo mistake"),
  inEditor("backup", k("예전 버전 찾기"), k("10분마다 남는 자동 백업과 직접 저장한 버전"), ["backup"], "백업 예전버전 복구 되살리기 날아갔어 버전 backup version restore recover"),
  inEditor("image", k("이미지로 저장"), k("대형을 모은 정리표를 그림으로 저장"), ["share", "save-image"], "이미지 사진 정리표 캡처 그림 저장 인쇄 공유 보내기 image picture photo print save share"),
  inEditor("file", k("파일로 내보내기"), k("다른 기기에서 불러올 수 있는 데이터 파일"), ["share", "save-file"], "파일 데이터 내보내기 공유 다른팀 보내기 저장 export file data send share"),
  // 목록
  { id: "new", name: k("새 대형"), say: k("네 명이 있는 빈 대형으로 시작"), place: "home", path: ["tab-home", "tab-device", "new-doc"], words: "새대형 새로만들기 새안무 처음부터 new create project" },
  { id: "import", name: k("파일에서 가져오기"), say: k("받은 데이터 파일을 대형으로 열기"), place: "home", path: ["tab-home", "tab-device", "new-doc"], words: "가져오기 불러오기 파일열기 import open load" },
  { id: "docs", name: k("목록에서 복사 · 삭제"), say: k("카드의 … 버튼에서 복사 · 올리기 · 삭제"), place: "home", path: ["tab-home", "tab-device", "doc-more"], words: "대형복사 안무복사 목록 목록삭제 안무삭제 사본 copy delete" },
  { id: "upload", name: k("클라우드에 올리기"), say: k("기기의 대형을 골라 클라우드에 저장, 로그인 필요"), place: "home", path: ["tab-home", "tab-cloud", "upload"], words: "클라우드 업로드 올리기 다른기기 웹에서 cloud upload" },
  { id: "link", name: k("링크로 공유"), say: k("클라우드 대형의 … 버튼에서 링크 만들기"), place: "home", path: ["tab-home", "tab-cloud", "cloud-more"], words: "링크 공유 링크공유 주소 초대 link share url" },
  { id: "trash", name: k("휴지통"), say: k("지운 클라우드 대형 되살리기"), place: "home", path: ["tab-home", "tab-cloud", "trash"], words: "휴지통 지운대형 삭제한 되살리기 trash bin restore" },
  // 플레이어 · 설정
  { id: "player", name: k("플레이어에 파일 넣기"), say: k("영상과 음원을 배속 · 구간 반복으로 재생"), place: "player", path: ["tab-player", "player-add"], words: "플레이어 연습영상 파일넣기 player" },
  { id: "folder", name: k("플레이어 폴더"), say: k("추가 버튼에서 새 폴더, 파일은 꾹 눌러 끌어 넣기"), place: "player", path: ["tab-player", "player-add"], words: "폴더 새폴더 정리 묶기 폴더만들기 folder" },
  { id: "repeat", name: k("플레이어 반복"), say: k("재생 화면의 반복 버튼, 한 곡 또는 폴더 전체"), place: "player", path: ["tab-player", "player-add", "player-item"], words: "한곡반복 전체반복 폴더반복 연속재생 다음곡 repeat" },
  { id: "language", name: k("언어"), say: k("화면에 나오는 말 바꾸기"), place: "settings", path: ["tab-settings", "language"], words: "언어 영어 english 한국어 language korean" },
  { id: "account", name: k("로그인"), say: k("로그인 · 로그아웃 · 계정 삭제"), place: "settings", path: ["tab-settings", "account"], words: "로그인 로그아웃 탈퇴 회원탈퇴 계정삭제 계정 구글 카카오 애플 login logout signin account google kakao apple" },
  // 로그인하지 않았으면 로그인하는 줄을 가리킨다
  { id: "logins", name: k("로그인 방법 연결"), say: k("한 계정에 카카오 · 구글 · Apple 함께 연결"), place: "settings", path: ["tab-settings", "logins"], words: "연결 카카오연결 구글연결 애플연결 계정연결 계정합치기 합치기 로그인추가 connect merge google kakao apple" },
  { id: "storage", name: k("저장 공간"), say: k("음원과 영상이 차지하는 크기"), place: "settings", path: ["tab-settings", "storage"], words: "저장공간 용량 비우기 캐시 storage cache" },
  { id: "jelly", name: k("도우미 꾸미기"), say: k("색 · 캐릭터 · 테두리 고르기, 끄기"), place: "settings", path: ["tab-settings", "jelly"], words: "도우미 꾸미기 도우미색 캐릭터 젤리 젤리색 푸딩 테두리 끄기 없애기 helper character jelly pudding outline" },
  { id: "practice", name: k("사용법 연습"), say: k("직접 해 보는 여섯 단계"), place: "settings", path: ["tab-settings", "practice"], words: "사용법 연습 튜토리얼 처음 배우기 설명서 tutorial practice learn guide use start" },
  { id: "clips", name: k("사용법 영상"), say: k("헷갈리기 쉬운 동작 다섯 가지"), place: "settings", path: ["tab-settings", "clips"], words: "사용법영상 설명영상 사용법 영상보기 howto" },
];
/* eslint-enable formplay/words */

/** 묻는 말에서 뜻이 없는 부분 */
const JUNK =
  /어떻게|어떡해|어디서|어디에|어디|하고싶어요?|고싶어요?|싶어요?|해줘요?|하려면|려면|알려줘|버튼|바꾸기|바꿀래|보기|켜기|쓰기|넣기|넣고|넣어요?|조절|설정|하기|방법|기능|있어요?|나요|좀|하는법|할래|뭐야|에요|예요|\b(?:how|do|does|i|can|to|the|a|an|my|where|is|what|in|of|want|change|add)\b|[?!.,~\s·]/g;
/** 같은 낱말을 칠 때마다 다시 풀지 않는다 @template T @param {(text: string) => T} make @returns {(text: string) => T} */
function remember(make) {
  /** @type {Map<string, T>} */
  const known = new Map();
  return (text) => {
    let made = known.get(text);
    if (made === undefined) known.set(text, (made = make(text)));
    return made;
  };
}
/** @param {string} text */
const strip = (text) => text.toLowerCase().replace(JUNK, "");
/** 띄어쓰기와 부호만 뺀다 @param {string} text */
const squeeze = (text) => text.toLowerCase().replace(/[?!.,~\s·]/g, "");
/** 기능마다의 비슷한 말. 이름은 말마다 다르다 */
const nameOf = remember(strip);
const wordsOf = remember((words) => words.split(" "));
const pairsOf = remember(pairs);
/** 자모 두 개씩 @param {string} text */
function pairs(text) {
  const d = text.normalize("NFD");
  return Array.from({ length: Math.max(0, d.length - 1) }, (_, i) => d.slice(i, i + 2));
}
/** 이보다 많이 겹쳐야 오타로 본다 */
const NEAR = 0.55;
/** 자모가 겹치는 정도 (0~1): 오타를 알아본다 @param {string} a @param {string} b */
function alike(a, b) {
  const one = pairsOf(a);
  const two = pairsOf(b);
  const total = one.length + two.length;
  // 길이가 너무 다르면 다 겹쳐도 닮지 않았다
  if ((2 * Math.min(one.length, two.length)) / total <= NEAR) return 0;
  const rest = two.slice();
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
 * @param {Topic} topic @param {string} plain 물은 말 그대로 @param {string} all @param {string[]} parts @param {string} name 지금 말의 이름
 * @returns {{ topic: Topic, s: number, part: number }} part: 물은 말에서 알아들은 만큼 (0~1)
 */
function score(topic, plain, all, parts, name) {
  // "3D 설정"과 "3D 보기"처럼 뜻 없는 말을 빼면 같아지는 것은 적은 그대로도 견준다
  const exact = plain === squeeze(name) || plain === squeeze(String(topic.name)) || wordsOf(topic.words).includes(plain);
  const named = exact || all === nameOf(name);
  const words = [...new Set([nameOf(String(topic.name)), nameOf(name), ...wordsOf(topic.words)])].filter(Boolean);
  // 영어는 낱말 단위로 견준다: play 가 player 에 걸리지 않게
  const hits = words.filter((word) => (LATIN.test(word) ? parts.some((part) => part === word || part === `${word}s`) : word.length > 1 && (all.includes(word) || plain.includes(word))));
  // "내보내기"를 알아들었으면 "보내기"는 또 세지 않는다
  const whole = hits.filter((word) => !hits.some((other) => other !== word && other.includes(word)));
  let s = exact ? 5 : named ? 3 : words.includes(all) ? 0.5 : 0;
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
      if (same <= NEAR) continue;
      near = Math.max(near, same);
      known = Math.max(known, (same * part.length) / all.length);
    }
  }
  return { topic, s: Math.max(s, near * 0.95), part: named ? 1 : known };
}

/**
 * 물은 말에 맞는 기능. sure: 하나로 정해도 되는지 (아니면 보여 주고 고르게 한다)
 * @param {string} question @param {(words: Words) => string} [read] 이름을 지금 말로 @returns {{ sure: boolean, topics: Topic[] }}
 */
export function findTopics(question, read = String) {
  const plain = squeeze(question);
  const all = strip(question);
  const parts = question.trim().toLowerCase().replace(/[?!.,~·]/g, " ").split(/\s+/).map(strip).filter(Boolean);
  // "3D로"처럼 토씨가 붙은 영어
  for (const part of [...parts]) for (const latin of part.match(/[a-z0-9]+/g) ?? []) if (latin !== part) parts.push(latin);
  if (!all) return { sure: false, topics: [] };
  const scored = TOPICS.map((topic) => score(topic, plain, all, parts, read(topic.name)))
    .filter(({ s }) => s > 0.5)
    .sort((a, b) => b.s - a.s);
  // 뚜렷이 맞는 것이 있으면 글자만 조금 닮은 것은 뺀다
  const found = scored.filter(({ s }) => s >= scored[0].s * 0.6);
  if (!found.length) return { sure: false, topics: [] };
  // 한 낱말만 알아듣고 나머지를 모르면 되묻는다
  const sure = found[0].s >= 0.8 && found[0].part >= 0.5 && (!found[1] || found[0].s - found[1].s > 0.28);
  return { sure, topics: found.slice(0, sure ? 1 : 3).map(({ topic }) => topic) };
}

/* ───────── 치는 동안의 제안 ───────── */

/** 이만큼은 쳐야 낱말 가운데에서도 찾는다 (푼 낱자) */
const INSIDE = 4;
const jamoOf = remember(jamo);
const initialsOf = remember(initials);
/** 토씨로 볼 수 있는 길이 (푼 낱자) */
const TAIL = 6;

/** 한 낱말이 이 말과 맞는 정도 (0 이면 아니다). 앞에서부터 맞을수록, 남은 글자가 적을수록 크다 @param {string} typed @param {string} word */
function fit(typed, word) {
  if (word === typed) return 5;
  if (word.startsWith(typed)) return 4 + typed.length / word.length;
  // "배속을"처럼 토씨까지 쳤다
  if (word.length >= INSIDE && typed.startsWith(word) && typed.length - word.length <= TAIL) return 3 + word.length / typed.length;
  return typed.length >= INSIDE && word.includes(typed) ? 2 + typed.length / word.length : 0;
}

/** @param {string} text @param {string} name @param {string[]} words */
function closeness(text, name, words) {
  const cho = asInitials(squeeze(text));
  if (cho) {
    const starts = name.split(/[\s·]+/).map(initials);
    if (squeeze(initialsOf(name)).startsWith(cho)) return 5;
    if (starts.some((one) => one.startsWith(cho))) return 4;
    return cho.length > 1 && words.some((word) => initialsOf(word).startsWith(cho)) ? 3 : 0;
  }
  // 보이는 이름과 맞는 것을 앞에
  const shown = [squeeze(name), ...name.toLowerCase().split(/[\s·]+/)].filter(Boolean).map(jamoOf);
  const hidden = words.map(jamoOf);
  /** @param {string} typed */
  const best = (typed) => Math.max(...shown.map((word) => fit(typed, word) && fit(typed, word) + 0.6), ...hidden.map((word) => fit(typed, word)));
  const whole = best(jamo(squeeze(text)));
  if (whole > 0) return whole;
  // 여러 낱말이면 맞는 낱말이 많을수록. 하나만 맞아도 보이되, 통째로 맞는 것(2 이상)보다는 뒤에
  const typed = text.toLowerCase().split(/[?!.,~\s·]+/).filter((one) => strip(one)).map(jamo);
  return typed.length > 1 ? typed.reduce((sum, one) => sum + best(one), 0) / typed.length / 4 : 0;
}

/**
 * 치는 동안 보일 기능. 다 치지 않은 글자와 첫소리로도 찾고, 맞는 것이 없으면 뜻이 비슷한 것을 준다
 * @param {string} text @param {(words: Words) => string} [read] 이름을 지금 말로 @param {number} [max] @returns {Topic[]}
 */
export function suggestTopics(text, read = String, max = 4) {
  if (!squeeze(text)) return [];
  const near = TOPICS.map((topic) => ({ topic, s: closeness(text, read(topic.name), wordsOf(topic.words)) })).filter(({ s }) => s > 0);
  // 같은 정도면 목록에 적은 순서 (sort 는 순서를 지킨다)
  near.sort((a, b) => b.s - a.s);
  const typed = near.filter(({ s }) => s >= 2).map(({ topic }) => topic);
  const { sure, topics } = findTopics(text, read);
  return [...new Set([...(sure ? topics : []), ...typed, ...topics, ...near.map(({ topic }) => topic)])].slice(0, max);
}
