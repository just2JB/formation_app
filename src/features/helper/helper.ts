import { useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { SETTINGS, savedSetting } from "@/lib/storage/useSavedSetting";
import type { ClipId } from "@/model/helperClips";
import { HOW, PEOPLE, SPOTS, type Place, type SpotName, type Topic } from "@/model/helperTopics";
import { k, t, type Words } from "@/model/i18n";
import type { Positions, XY } from "@/model/types";
import { ROOT, spotOf, subscribeSpots, type Deck, type Rect, type Spot } from "./spots";

/** 감쌀 요소. side · fx: 캐릭터가 앉을 자리 · tap: 손이 눌러 보인다 */
export type Aim = {
  layer: string;
  spot: Spot;
  rect: Rect;
  side: "top" | "bottom" | null;
  fx: number | null;
  tap: boolean;
  /** 여러 단계일 때 몇 번째인지 */
  label: string;
  /** 옆에 적을 이름과 설명 */
  say: Say | null;
};
type Say = { title: Words; note: Words };

/** 무대 위에서 손으로 보이는 것. move: 이 사람들을 점선 자리까지 (held: 지금 끌고 있다) · frame: 빈 곳을 꾹 눌러 끌어 모두 감싸기 */
export type Coach = { kind: "move"; from: Positions; to: Record<string, XY>; held: boolean } | { kind: "frame" };

type State = {
  /** 제자리를 떠나 있다: 앉아 있던 젤리는 그리지 않는다 */
  out: boolean;
  /** 떠나온 자리 */
  from: Rect | null;
  /** 제자리로 돌아가는 중. 아니면 가리킬 것을 찾는 동안 떠나온 자리에서 기다린다 */
  back: boolean;
  asking: boolean;
  aim: Aim | null;
  /** 돌아가기 전에 한 번 뛴다 */
  cheer: boolean;
  /** 가리키던 것을 누를 때마다 는다: 캐릭터가 출렁인다 */
  ripples: number;
  /** 연습 중인 대형 */
  practice: string | null;
  /** 연습이 끝나고 자리를 알려 주는 동안 */
  hint: boolean;
  /** 사용법 영상. all: 다섯 가지를 넘겨 볼 수 있게 */
  clip: { id: ClipId; all: boolean } | null;
  coach: Coach | null;
  /** 보인 대로 꾹 눌러 감싸는 중 */
  grip: boolean;
  /** 무대를 누르고 있는 동안 설명을 치운다 */
  hush: boolean;
  /** 폰 가로: 가리키는 버튼이 보이게 타임라인을 내려 두거나 올려 둔다 */
  deck: Deck;
};

let state: State = { out: false, from: null, back: false, asking: false, aim: null, cheer: false, ripples: 0, practice: null, hint: false, clip: null, coach: null, grip: false, hush: false, deck: null };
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
  "tab-cloud": ["home"],
  doc: ["home"],
  "doc-more": ["home"],
  "cloud-more": ["home"],
  "new-doc": ["home"],
  upload: ["home"],
  trash: ["home"],
  "player-add": ["player"],
  "player-item": ["player"],
  account: ["settings"],
  logins: ["settings"],
  language: ["settings"],
  storage: ["settings"],
  jelly: ["settings"],
  practice: ["settings"],
  clips: ["settings"],
  "seat-home": ["home"],
  "seat-player": ["player"],
  "seat-settings": ["settings"],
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
  if (state.aim && isCovered()) set({ aim: null, back: true });
}

/** 탭의 화면은 다른 화면 뒤에도 남아 있어서, 지금 화면의 것인지도 본다 */
const isHere = (name: Spot) => spotOf(name) != null && !isCovered() && (PLACES[name] ?? ["editor"]).includes(where);

/** 지금 열린 편집기. people: 모두 몇 명인지 · view3d: 3D 로 보고 있다 · bends: 휠 동선을 보여 주는 버튼 · calm: 재생 · 마킹을 멈추고 평면으로 되돌린다 · unpick: 고른 사람을 푼다 */
type OpenEditor = { canEdit: boolean; people: number; view3d: boolean; bends: "next" | "ghost" | null; calm: () => void; unpick: () => void };
let editor: OpenEditor | null = null;
export function noteEditor(open: OpenEditor) {
  editor = open;
  return () => {
    if (editor === open) editor = null;
  };
}
const inEditor = ({ place }: Topic) => where === "editor" && place === "editor";
/** 보기 전용에서도 그 칸까지는 열리지만, 고칠 수 있을 때만 쓰는 자리 */
const EDITS: Spot[] = ["bend", "load-audio", "beat-tempo"];
const leastOf = (spot: Spot) => PEOPLE[spot as keyof typeof PEOPLE] ?? 0;
/** 지금 이 대형에서 할 수 없는 까닭. 할 수 있으면 null */
export function whyNot(topic: Topic): Words | null {
  if (!inEditor(topic) || !editor) return null;
  const { path } = topic;
  if (!editor.canEdit && (path.some((spot) => EDITS.includes(spot)) || !path.some(isHere))) return k("보기 전용 대형에는 없는 버튼");
  if (editor.people < Math.max(...path.map(leastOf))) return k("인원을 더 추가해야 쓸 수 있는 기능");
  return path.includes("bend") && !editor.bends ? k("앞뒤 대형과 자리가 다른 사람이 있어야 나오는 점") : null;
}
/**
 * 휘는 점은 그 동선을 보여 주는 버튼 다음에 나온다. 휠 동선이 없는 대형에서는 버튼까지만 알려 준다.
 * 3D 에서는 사람을 고르기만 하면 3D 설정이 열린다
 */
function stepsOf(path: Spot[]) {
  if (!editor) return path;
  const { bends, view3d } = editor;
  if (view3d && path.includes("pose3d")) return path.filter((spot) => spot !== "dancer-set");
  if (!path.includes("bend")) return path;
  return bends ? path.map((spot) => (spot === "next" ? bends : spot)) : path.filter((spot) => spot !== "bend");
}
/** 화면에 있는 것 가운데 맨 뒤. 동선을 보여 주는 버튼은 재생 모드에도 있지만 휘는 점은 편집 모드에만 있다 */
const reachedIn = (steps: Spot[]) =>
  steps.findLastIndex((spot) => isHere(spot) && !((spot === "next" || spot === "ghost") && steps.includes("bend") && isHere("to-edit")));

/** 돌아갈 자리 */
export function seatRect(tell: (rect: Rect | null) => void) {
  const seat = (["seat-practice", `seat-${where}`] as Spot[]).find(isHere);
  if (seat) spotOf(seat)?.measure(tell);
  else tell(null);
}

/** 이것 다음에 거칠 것. 대형은 편집 모드로 열려서 편집으로 바꿀 일이 없다 */
const pathAfter = (path: Spot[], at: number) => path.slice(at + 1).filter((spot) => spot !== "to-edit");

/* ───────── 가리키기 ───────── */

type Want = {
  steps: Spot[];
  /** 버튼과 상관없이 타임라인을 이렇게 둔다 */
  deck?: Deck;
  side: Aim["side"];
  fx: Aim["fx"];
  tap: boolean;
  /** 물은 것을 안내하는 중: 다른 곳을 누르면 그만두고, 마지막 것을 누르면 끝난다 */
  guide: Topic | null;
};
let want: Want | null = null;
/** 안내에서 지나온 길: 처음에 몇 단계였는지 */
let total = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let waitedSince = 0;
let aimedAt = 0;
/** 사람을 고르는 무대: 이 안을 누르는 것은 안내를 따르는 것이다 */
let room: Rect | null = null;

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
const READ_MS = 7000;
const READ_LOST_MS = 60000;

/** 화면을 읽어 주는 기능을 쓰는 중. 그때의 누름은 noteTouch 로 오지 않는다 */
let reading = false;
let readAgain = false;
/** 버튼 이름을 다 읽고 나서 설명을 읽기까지 */
const READ_SAY_MS = 1600;
if (Platform.OS !== "web") {
  const note = (on: boolean) => {
    reading = on;
  };
  AccessibilityInfo.isScreenReaderEnabled().then(note, () => {});
  AccessibilityInfo.addEventListener("screenReaderChanged", note);
}

const near = (a: Rect, b: Rect) => [a.x - b.x, a.y - b.y, a.w - b.w, a.h - b.h].every((off) => Math.abs(off) < 1.5);
/** 움직이는 것을 가리키면 앉자마자 다시 옮겨 앉게 된다: 이만큼 사이를 두고 두 번 재서 같은 자리일 때까지 기다린다 */
const STILL_MS = 60;
const MOVING_MAX_MS = 1200;
let last: { entry: object; rect: Rect; since: number } | null = null;
function isStill(entry: object, rect: Rect) {
  const now = Date.now();
  const same = last?.entry === entry ? last : null;
  last = { entry, rect, since: same?.since ?? now };
  return same != null && (near(same.rect, rect) || now - same.since > MOVING_MAX_MS);
}

const later = (ms: number, scrolled = false) => {
  clearTimeout(timer);
  timer = setTimeout(() => look(scrolled), ms);
};
/** 여러 명을 고르면 생기는 버튼. 여러 명 고르기는 누르기만 해서는 끝나지 않는다 */
const PICKED: Spot = "bar-spacing";
subscribeSpots((name) => {
  if (name === PICKED && spotOf(name) && want?.guide && want.steps.at(-1) === "crowd") return release(true);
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

/** 마지막 버튼에는 그 기능의 설명을, 거쳐 가는 버튼에는 이름만으로 모를 때만 */
function sayOf(topic: Topic, spot: Spot, last: boolean): Say | null {
  if (last) return { title: topic.name, note: topic.say };
  const note = HOW[spot as SpotName];
  return note ? { title: SPOTS[spot as SpotName], note } : null;
}

function look(scrolled: boolean) {
  const asked = want;
  if (!asked) return;
  const steps = stepsOf(asked.steps);
  const at = reachedIn(steps);
  const spot = steps[at];
  const entry = spot && spotOf(spot);
  const miss = () => {
    if (want !== asked) return;
    // 여는 데 걸리는 시간은 세지 않는다
    if (isCovered()) waitedSince = Date.now();
    // 연습에서 감싸고 있던 버튼이 사라졌다 (재생 모드로 바꾸면)
    if (!asked.guide && state.aim) set({ aim: null, back: true });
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
  const isAt = (old: Aim, rect: Rect) => old.spot === spot && old.layer === entry.layer && near(old.rect, rect);
  const point = (rect: Rect) => {
    waitedSince = Date.now();
    last = null;
    room = null;
    entry.room?.((stage) => {
      if (want === asked) room = stage;
    });
    const { side, fx, tap } = asked;
    const old = state.aim;
    if (old && isAt(old, rect)) {
      if (asked.guide && reading) {
        const passed = Date.now() - aimedAt;
        if (passed > (pathAfter(steps, at).length ? READ_LOST_MS : READ_MS)) return stopGuide();
        if (readAgain && passed > READ_AGAIN_MS) {
          readAgain = false;
          entry.focus?.();
          const { say } = old;
          if (say) setTimeout(() => state.aim?.say === say && AccessibilityInfo.announceForAccessibility(t(say.note)), READ_SAY_MS);
        }
      }
      if (!asked.guide || reading) later(WATCH_MS, true);
      return;
    }
    const fresh = old?.spot !== spot;
    if (fresh) aimedAt = Date.now();
    const left = 1 + pathAfter(steps, at).length;
    total = Math.max(total, left);
    const label = asked.guide && total > 1 ? `${total - left + 1} / ${total}` : "";
    const say = asked.guide && sayOf(asked.guide, spot, left === 1);
    set({ out: true, back: false, cheer: false, hush: state.hush && !fresh, aim: { layer: entry.layer, spot, rect, side, fx, tap, label, say } });
    // 창이 미끄러져 들어오는 중에 쟀으면 고친다
    later(SETTLE_MS + 60, true);
    if (!asked.guide || !reading || !fresh) return;
    readAgain = true;
    entry.focus?.();
  };
  entry.measure((rect) => {
    if (want !== asked) return;
    if (!rect) return miss();
    if (!(state.aim && isAt(state.aim, rect)) && !isStill(entry, rect)) return later(STILL_MS, scrolled);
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
  last = null;
  total = 0;
  waitedSince = Date.now();
  later(wait);
}

function release(cheer: boolean) {
  want = null;
  room = null;
  clearTimeout(timer);
  const away = state.aim != null && state.aim.layer !== ROOT;
  // 따로 뜬 창에서 끝나면 그 창에서 사라지고, 자리에 바로 앉는다
  set({ aim: null, cheer, asking: false, hush: false, back: true, ...(away ? { out: false, from: null } : null) });
  // 연습은 끄는 동안에도 내려 둔다. 안내는 누른 것이 다 눌린 뒤에 되돌린다
  if (state.deck && !state.practice) setTimeout(() => !want && set({ deck: null }), DECK_MS * 2);
}

/** 제자리로 다 돌아왔다 */
export const settle = () => set({ out: false, from: null, back: false, cheer: false });

/** 연습에서: 이것을 감싼다. 여럿이면 화면에 있는 것 가운데 맨 뒤 */
export const aimAt = (steps: Spot[], look: Partial<Pick<Want, "side" | "fx" | "tap" | "deck">> = {}) =>
  begin({ steps, side: null, fx: null, tap: false, ...look, guide: null }, 60);
export const aimOff = (cheer = false) => {
  if (want || state.aim) release(cheer);
};

/** 무대 위에서 손으로 보인다. null 이면 치운다 */
export const showCoach = (coach: Coach | null) => {
  if (coach !== state.coach) set({ coach });
};
export const setGrip = (grip: boolean) => {
  if (grip !== state.grip) set({ grip });
};

/* ───────── 물어보기 ───────── */

export function ask(from: Rect | null) {
  if (state.out || state.practice) return;
  // 버튼을 기다리던 안내가 남아 있으면 물어보는 중에 끼어든다
  want = null;
  room = null;
  clearTimeout(timer);
  set({ asking: true, out: true, back: false, aim: null, from, hint: false });
}
/** 물어보는 창에 앉아 있던 자리에서 떠난다. 창이 닫히기 전에 재 둔다 */
function leaveAsk(then: () => void) {
  const box = state.asking ? spotOf("ask") : undefined;
  if (!box) return then();
  box.measure((from) => {
    if (from) set({ from });
    then();
  });
}
export const closeAsk = () => leaveAsk(() => release(false));

/** 그 기능까지 안내한다 */
export const lead = (topic: Topic) => leaveAsk(() => startGuide(topic));
function startGuide(topic: Topic) {
  const none = !topic.path.some(isHere);
  const far = none && !inEditor(topic);
  set({ asking: false, back: false, clip: null });
  // 두 번 누른 것의 둘째 누름에 그만두지 않게
  aimedAt = Date.now();
  /** 평면에서만 나오는 것 */
  const flat = topic.path.findLast((spot) => spot === "zoom" || spot === "bend");
  // 재생 · 마킹 중이거나, 3D 로 보거나, 사람을 고르고 있으면 없는 버튼도 있다
  if ((none && !far) || (where === "editor" && flat && !isHere(flat))) editor?.calm();
  // 폰에서는 고른 사람 칸이 타임라인과 그 위의 버튼을 덮는다
  else if (where === "editor" && !topic.path.some(leastOf)) editor?.unpick();
  begin({ steps: topic.path, side: null, fx: null, tap: false, guide: topic }, far ? SETTLE_MS : 60);
  if (far) navigate(topic.place === "editor" ? "home" : topic.place);
}
const stopGuide = () => release(false);

const SLOP = 10;
let touchedAt = 0;
let pressedAt = 0;
/** 그 뒤로 화면을 누른 적이 있는지 */
export const pressedSince = (when: number) => pressedAt > when;
/** 화면을 누르기 시작할 때마다. 누름은 그대로 아래로 간다 */
export function noteTouch(x: number, y: number) {
  const { aim } = state;
  const now = Date.now();
  pressedAt = now;
  // 창 안의 누름은 창과 앱 화면이 모두 듣는다
  if (!want?.guide || !aim || now - touchedAt < 60) return;
  touchedAt = now;
  const rect = room ?? aim.rect;
  const inside = x > rect.x - SLOP && x < rect.x + rect.w + SLOP && y > rect.y - SLOP && y < rect.y + rect.h + SLOP;
  if (!inside) {
    // 안내가 시작되자마자 잘못 누른 것은 봐준다
    if (now - aimedAt > 400) stopGuide();
  } else if (aim.spot === stepsOf(want.steps).at(-1) && (aim.spot !== "crowd" || spotOf(PICKED))) release(true);
  else {
    waitedSince = now;
    if (room) hush();
    else set({ ripples: state.ripples + 1 });
  }
}

/** 무대에서 고르는 동안 설명이 사람을 가리지 않게. 고르지 못했으면 다시 나온다 */
const HUSH_MS = 2200;
let hushed: ReturnType<typeof setTimeout> | undefined;
function hush() {
  set({ hush: true });
  clearTimeout(hushed);
  hushed = setTimeout(() => set({ hush: false }), HUSH_MS);
}

/* ───────── 사용법 영상 ───────── */

/** 다른 것을 알려 주고 있으면 저절로 뜨는 것은 참는다 */
export const isBusy = () => state.practice != null || state.asking || want != null || state.clip != null;
export function showClip(id: ClipId, all = false) {
  if (want || state.asking) release(false);
  set({ clip: { id, all } });
}
export const closeClip = () => set({ clip: null });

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
  const seat = shown ? from : null;
  set({ practice: null, coach: null, aim: null, cheer: false, hint: shown, out: seat != null, from: seat, back: true, deck: null });
  if (shown) setTimeout(() => set({ hint: false }), HINT_MS);
}
const HINT_MS = 3200;

/** 젤리가 자리로 옮겨 앉는다 (첫 화면의 카드에서) */
export const sitFrom = (from: Rect | null) => set({ out: from != null, from, back: true });

/** 화면이 바뀔 때마다 */
export function setPlace(pathname: string, go: (to: Place) => void) {
  navigate = go;
  const next = placeOf(pathname);
  if (next === where) return;
  where = next;
  hideUnder();
  // 연습할 대형이 다 열리기 전에 나왔다
  if (state.practice && next !== "editor" && next !== "other") endPractice(null, false);
  if (state.clip) closeClip();
  if (state.asking) release(false);
  else if (want) later(SETTLE_MS);
}
