import { useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { SETTINGS, savedSetting } from "@/lib/storage/useSavedSetting";
import type { Place, Topic } from "@/model/helperTopics";
import { ROOT, spotOf, subscribeSpots, type Deck, type Rect, type Spot } from "./spots";

/** 감쌀 요소. side · fx: 눈이 있는 혹의 자리 · pull: 끌라고 늘어나는 길이 */
export type Aim = {
  layer: string;
  spot: Spot;
  rect: Rect;
  side: "top" | "bottom" | null;
  fx: number | null;
  pull: number;
  /** 여러 단계일 때 몇 번째인지 */
  label: string;
};

type State = {
  /** 제자리를 떠나 있다: 앉아 있던 젤리는 그리지 않는다 */
  out: boolean;
  /** 떠나온 자리 */
  from: Rect | null;
  asking: boolean;
  aim: Aim | null;
  /** 돌아가기 전에 한 번 뛴다 */
  cheer: boolean;
  /** 물결칠 때마다 는다 */
  ripples: number;
  /** 연습 중인 대형 */
  practice: string | null;
  /** 연습이 끝나고 자리를 알려 주는 동안 */
  hint: boolean;
  /** 폰 가로: 가리키는 버튼이 보이게 타임라인을 내려 두거나 올려 둔다 */
  deck: Deck;
};

let state: State = { out: false, from: null, asking: false, aim: null, cheer: false, ripples: 0, practice: null, hint: false, deck: null };
const listeners = new Set<() => void>();
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((tell) => tell());
}
export function useHelper<T>(pick: (now: State) => T): T {
  const read = () => pick(state);
  return useSyncExternalStore(subscribe, read, read);
}

/* ───────── 지금 화면 ───────── */

/** other: 로그인 · 휴지통 · 플레이어로 재생하는 화면처럼 젤리가 없는 곳 */
type Where = Place | "other";
let where: Where = "home";
let navigate: (to: Place) => void = () => {};

export function placeOf(pathname: string): Where {
  if (pathname === "/") return "home";
  if (pathname.startsWith("/player")) return "player";
  if (pathname.startsWith("/settings")) return "settings";
  return pathname.startsWith("/choreo/") ? "editor" : "other";
}

const PLACES: Partial<Record<Spot, Where[]>> = {
  "tab-home": ["home", "player", "settings"],
  "tab-player": ["home", "player", "settings"],
  "tab-settings": ["home", "player", "settings"],
  "tab-device": ["home"],
  doc: ["home"],
  "new-doc": ["home"],
  "player-add": ["player"],
  account: ["settings"],
  logins: ["settings"],
  language: ["settings"],
  jelly: ["settings"],
  practice: ["settings"],
  "seat-home": ["home"],
  "seat-player": ["player"],
  "seat-settings": ["settings"],
  ask: ["home", "player", "settings", "editor"],
};
let covers = 0;
/** 대형을 여는 화면이 덮고 있는 동안. 편집기는 그 아래에서 먼저 그려진다 */
export function coverEditor() {
  covers += 1;
  hideUnder();
  return () => {
    covers -= 1;
    if (want) later(COVER_MS);
  };
}
const isCovered = () => covers > 0 && where === "editor";
/** 목록에서 안내하다 대형을 열었다: 목록의 버튼을 감싼 채로 여는 화면 위에 남지 않게 */
function hideUnder() {
  if (state.aim && isCovered()) set({ aim: null });
}

/** 탭의 화면은 다른 화면 뒤에도 남아 있어서, 지금 화면의 것인지도 본다 */
const isHere = (name: Spot) => spotOf(name) != null && !isCovered() && (PLACES[name] ?? ["editor"]).includes(where);

/** 지금 열린 편집기. calm: 재생 · 마킹을 멈추고 평면으로 되돌린다 */
type OpenEditor = { canEdit: boolean; calm: () => void };
let editor: OpenEditor | null = null;
export function noteEditor(open: OpenEditor) {
  editor = open;
  return () => {
    if (editor === open) editor = null;
  };
}
const inEditor = ({ place }: Topic) => where === "editor" && place === "editor";
/** 보기 전용 대형에는 고치는 버튼이 없다 */
export const canLead = (topic: Topic) => !inEditor(topic) || editor?.canEdit !== false || topic.path.some(isHere);

/** 돌아갈 자리 */
export function seatRect(tell: (rect: Rect | null) => void) {
  const seat = (["seat-practice", `seat-${where}`] as Spot[]).find(isHere);
  if (seat) spotOf(seat)?.measure(tell);
  else tell(null);
}

/** 이것 다음에 거칠 것. 대형은 편집 모드로 열려서 편집으로 바꿀 일이 없다 */
const pathAfter = (path: Spot[], at: number) => path.slice(at + 1).filter((spot) => spot !== "to-edit");

/** 지금 화면에서 이어지는 길. 다른 화면에서 시작하면 그 화면으로 데려간 뒤의 길 */
export function pathFrom({ path, place }: Topic): Spot[] {
  const at = path.findLastIndex(isHere);
  if (at >= 0) return [path[at], ...pathAfter(path, at)];
  const tab = place === "editor" ? "tab-home" : (`tab-${place}` as Spot);
  return path.filter((spot) => spot !== tab && spot !== "tab-device" && spot !== "to-edit");
}

/* ───────── 가리키기 ───────── */

type Want = {
  steps: Spot[];
  /** 버튼과 상관없이 타임라인을 이렇게 둔다 */
  deck?: Deck;
  side: Aim["side"];
  fx: Aim["fx"];
  pull: number;
  /** 물은 것을 안내하는 중: 다른 곳을 누르면 그만두고, 마지막 것을 누르면 끝난다 */
  guide: boolean;
};
let want: Want | null = null;
/** 안내에서 지나온 길: 처음에 몇 단계였는지 */
let total = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let waitedSince = 0;
let aimedAt = 0;

/** 새 화면 · 창이 다 놓일 때까지 */
const SETTLE_MS = 340;
/** 다음 버튼이 이만큼 안 나오면 그만둔다 */
const LOST_MS = 4000;
const RETRY_MS = 250;
const SCROLL_MS = 380;
/** 덮은 화면이 다 걷힐 때까지 */
const COVER_MS = 260;
/** 타임라인이 다 내려갈 때까지 */
const DECK_MS = 280;
/** 연습하는 동안 감싼 버튼이 옮겨 갔는지 다시 보는 사이 */
const WATCH_MS = 500;
/** 화면을 읽어 줄 때: 새로 열린 창은 첫 항목부터 읽으므로 한 번 더 옮기기까지 · 마지막 버튼을 알려 주고 돌아가기까지 · 누르지 않고 두면 그만두기까지 */
const READ_AGAIN_MS = 900;
const READ_MS = 3500;
const READ_LOST_MS = 60000;

/** 화면을 읽어 주는 기능을 쓰는 중. 그때의 누름은 noteTouch 로 오지 않는다 */
let reading = false;
let readAgain = false;
if (Platform.OS !== "web") {
  const note = (on: boolean) => {
    reading = on;
  };
  AccessibilityInfo.isScreenReaderEnabled().then(note, () => {});
  AccessibilityInfo.addEventListener("screenReaderChanged", note);
}

const later = (ms: number, scrolled = false) => {
  clearTimeout(timer);
  timer = setTimeout(() => look(scrolled), ms);
};
subscribeSpots((name) => {
  // 뒤에 남은 화면의 버튼은 눌린 움직임이 끝날 때까지 몇 번이고 다시 등록된다
  if (want?.steps.includes(name) && (isHere(name) || state.aim?.spot === name)) later(SETTLE_MS);
});

let screen = { w: 0, h: 0 };
export const setScreen = (w: number, h: number) => {
  screen = { w, h };
  // 화면을 돌리면 다시 잰다
  if (want) later(SETTLE_MS);
};
const fits = ({ x, y, w, h }: Rect, box: Rect) => x > box.x - 8 && y > box.y - 8 && x + w < box.x + box.w + 8 && y + Math.min(h, 80) < box.y + box.h + 8;
/** 폰 가로: 타임라인이 무대 아래쪽에 떠 있다 */
const floats = () => screen.w > screen.h && screen.h <= 500;

function look(scrolled: boolean) {
  const asked = want;
  if (!asked) return;
  const at = asked.steps.findLastIndex(isHere);
  const spot = asked.steps[at];
  const entry = spot && spotOf(spot);
  const miss = () => {
    if (want !== asked) return;
    // 여는 데 걸리는 시간은 세지 않는다
    if (isCovered()) waitedSince = Date.now();
    // 연습에서 감싸고 있던 버튼이 사라졌다 (재생 모드로 바꾸면)
    if (!asked.guide && state.aim) set({ aim: null });
    if (asked.guide && Date.now() - waitedSince > LOST_MS) stopGuide();
    else later(RETRY_MS);
  };
  if (!entry) return miss();
  // 따로 뜬 창 안을 가리키는 동안에는 그대로 둔다
  const deck = entry.layer !== ROOT ? state.deck : floats() ? (asked.deck ?? entry.deck ?? null) : null;
  if (deck !== state.deck) {
    set({ deck });
    later(DECK_MS, scrolled);
    return;
  }
  const point = (rect: Rect) => {
    waitedSince = Date.now();
    const { side, fx, pull, steps } = asked;
    const old = state.aim;
    const near = (a: number, b: number) => Math.abs(a - b) < 1.5;
    if (
      old?.spot === spot &&
      old.layer === entry.layer &&
      near(old.rect.x, rect.x) &&
      near(old.rect.y, rect.y) &&
      near(old.rect.w, rect.w) &&
      near(old.rect.h, rect.h)
    ) {
      if (asked.guide && reading) {
        const passed = Date.now() - aimedAt;
        if (passed > (pathAfter(steps, at).length ? READ_LOST_MS : READ_MS)) return stopGuide();
        if (readAgain && passed > READ_AGAIN_MS) {
          readAgain = false;
          entry.focus?.();
        }
      }
      if (asked.guide ? reading : spot !== "ask") later(WATCH_MS, true);
      return;
    }
    const fresh = old?.spot !== spot;
    if (fresh) aimedAt = Date.now();
    const left = 1 + pathAfter(steps, at).length;
    total = Math.max(total, left);
    const label = asked.guide && total > 1 ? `${total - left + 1} / ${total}` : "";
    set({ out: true, cheer: false, aim: { layer: entry.layer, spot, rect, side, fx, pull, label } });
    // 창이 미끄러져 들어오는 중에 쟀으면 고친다
    later(SETTLE_MS + 60, true);
    if (!asked.guide || !reading || !fresh) return;
    readAgain = true;
    entry.focus?.();
  };
  entry.measure((rect) => {
    if (want !== asked) return;
    if (!rect) return miss();
    const { reveal, frame } = entry;
    if (scrolled || !reveal) return point(rect);
    const check = (box: Rect | null) => {
      if (want !== asked) return;
      if (box && fits(rect, box)) return point(rect);
      reveal();
      later(SCROLL_MS, true);
    };
    if (frame) frame(check);
    else check({ x: 0, y: 0, ...screen });
  });
}

function begin(next: Want, wait: number) {
  want = next;
  total = 0;
  waitedSince = Date.now();
  later(wait);
}

function release(cheer: boolean) {
  want = null;
  clearTimeout(timer);
  const away = state.aim != null && state.aim.layer !== ROOT;
  // 따로 뜬 창에서 끝나면 그 창에서 사라지고, 자리에 바로 앉는다
  set({ aim: null, cheer, asking: false, out: state.out && !away });
  // 연습은 끄는 동안에도 내려 둔다. 안내는 누른 것이 다 눌린 뒤에 되돌린다
  if (state.deck && !state.practice) setTimeout(() => !want && set({ deck: null }), DECK_MS * 2);
}

/** 제자리로 다 돌아왔다 */
export const settle = () => set({ out: false, from: null, cheer: false });

/** 연습에서: 이것을 감싼다. 여럿이면 화면에 있는 것 가운데 맨 뒤 */
export const aimAt = (steps: Spot[], look: Partial<Pick<Want, "side" | "fx" | "pull" | "deck">> = {}) =>
  begin({ steps, side: null, fx: null, pull: 0, ...look, guide: false }, 60);
export const aimOff = (cheer = false) => {
  if (want || state.aim) release(cheer);
};

/* ───────── 물어보기 ───────── */

export function ask(from: Rect | null) {
  if (state.out || state.practice) return;
  set({ asking: true, out: true, from, hint: false });
  begin({ steps: ["ask"], side: "top", fx: 0.09, pull: 0, guide: false }, 30);
}
export const closeAsk = () => release(false);
/** 입력칸이 움직였다 (키보드 · 결과) */
export const reaim = () => {
  if (want) later(30);
};
export const ripple = () => set({ ripples: state.ripples + 1 });

/** 그 기능까지 안내한다 */
export function lead(topic: Topic) {
  const none = !topic.path.some(isHere);
  const far = none && !inEditor(topic);
  set({ asking: false });
  // 두 번 누른 것의 둘째 누름에 그만두지 않게
  aimedAt = Date.now();
  // 재생 · 마킹 중이거나 3D 로 보고 있으면 없는 버튼도 있다
  if (none && !far) editor?.calm();
  begin({ steps: topic.path, side: null, fx: null, pull: 0, guide: true }, far ? SETTLE_MS : 60);
  if (far) navigate(topic.place === "editor" ? "home" : topic.place);
}
const stopGuide = () => release(false);

const SLOP = 10;
let touchedAt = 0;
/** 화면을 누르기 시작할 때마다. 누름은 그대로 아래로 간다 */
export function noteTouch(x: number, y: number) {
  const { aim } = state;
  const now = Date.now();
  // 창 안의 누름은 창과 앱 화면이 모두 듣는다
  if (!want?.guide || !aim || now - touchedAt < 60) return;
  touchedAt = now;
  const { rect } = aim;
  const inside = x > rect.x - SLOP && x < rect.x + rect.w + SLOP && y > rect.y - SLOP && y < rect.y + rect.h + SLOP;
  if (!inside) {
    // 안내가 시작되자마자 잘못 누른 것은 봐준다
    if (now - aimedAt > 400) stopGuide();
  } else if (aim.spot === want.steps.at(-1)) release(true);
  else {
    waitedSince = now;
    ripple();
  }
}

/* ───────── 연습 ───────── */

export const startPractice = (id: string) => {
  aimOff();
  set({ practice: id, hint: false });
};
/** hint: 젤리가 제자리로 가서, 물어볼 때는 여기라고 알려 준다 */
export function endPractice(from: Rect | null, hint: boolean) {
  want = null;
  clearTimeout(timer);
  const shown = hint && savedSetting(SETTINGS.helper) === 1;
  set({ practice: null, aim: null, cheer: false, hint: shown, out: shown && from != null, from, deck: null });
  if (shown) setTimeout(() => set({ hint: false }), HINT_MS);
}
const HINT_MS = 3200;

/** 젤리가 자리로 옮겨 앉는다 (첫 화면의 카드에서) */
export const sitFrom = (from: Rect | null) => set({ out: from != null, from });

/** 화면이 바뀔 때마다 */
export function setPlace(pathname: string, go: (to: Place) => void) {
  navigate = go;
  const next = placeOf(pathname);
  if (next === where) return;
  where = next;
  hideUnder();
  // 연습할 대형이 다 열리기 전에 나왔다
  if (state.practice && next !== "editor" && next !== "other") endPractice(null, false);
  if (state.asking) release(false);
  else if (want) later(SETTLE_MS);
}
