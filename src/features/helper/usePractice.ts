import { useEffect, useReducer, useRef } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import { useSavedFlag, SETTINGS } from "@/lib/storage/useSavedSetting";
import { planMove, reached } from "@/model/coach";
import { formationTimes } from "@/model/formationModel";
import type { ClipId } from "@/model/helperClips";
import { k, type Words } from "@/model/i18n";
import type { ChoreoDoc, XY } from "@/model/types";
import type { EditorState } from "@/features/editor/hooks/useEditor";
import { aimAt, aimOff, endPractice, showCoach, useHelper } from "./helper";
import { spotOf } from "./spots";

/** 한 명 옮기기 → 사람 추가 → 대형 추가 → 여러 명 고르기 → 함께 옮기기 → 재생 → 끝 */
type Step = "drag" | "people" | "add" | "select" | "group" | "play" | "end";
const ORDER: Step[] = ["drag", "people", "add", "select", "group", "play"];

/** 한 단계를 마치고 다음을 가리키기까지 */
const PRAISE_MS = 900;
/** 꾹 누르지 않고 끌어서 밀린 무대를 되돌리기까지 */
const BACK_MS = 450;
/** 두 대형 사이를 다 움직이고 나서 멈추기까지 */
const AFTER_MS = 700;

/** 끌어서 옮기는 단계: 누구를 어디까지. up: 화면에서 위로 간다 */
type Goal = { key: string; to: Record<string, XY>; up: boolean };

export type Practice = {
  /** 지금 할 일과, 어떻게 하는지 */
  text: Words;
  note: Words | null;
  /** 이 단계를 보여 주는 영상 */
  clip: ClipId | null;
  /** 마친 단계 수 · 모두 몇 단계인지 */
  done: number;
  count: number;
  ended: boolean;
  finish: () => void;
};

/** 첫 사용 연습. 진짜 편집기에서 직접 해 보면 다음으로 넘어간다. 연습 중이 아니면 null */
export function usePractice(editor: EditorState, id: string): Practice | null {
  const on = useHelper((now) => now.practice === id);
  const [, setMet] = useSavedFlag(SETTINGS.helperMet);
  const [{ step, praising, short }, move] = useReducer(
    (now: { step: Step; praising: boolean; short: boolean }, act: "did" | "short" | "next" | Step) =>
      act === "did" || act === "short"
        ? { ...now, praising: act === "did", short: act === "short" }
        : { step: act === "next" ? (ORDER[ORDER.indexOf(now.step) + 1] ?? "end") : act, praising: false, short: false },
    { step: "drag", praising: false, short: false },
  );
  const { edits, now, play, selection, view, windows } = editor;
  const { stageView } = editor.screen;
  const { doc } = edits;
  const holding = edits.held != null;
  const running = play.playing || play.counting;
  const last = doc.formations.length - 1;
  const many = selection.ids.length >= 2;
  /** 새로 넣을 사람의 이름을 적는 중 */
  const naming = windows.shown.prompt != null;
  /** 점선 자리로 끄는 단계에서 끌고 있다 · 빈 곳을 꾹 눌러 감싸고 있다 */
  const carrying = holding && (step === "drag" || step === "group");
  const sweeping = useHelper((now) => now.grip) && step === "select";

  /** 단계를 시작할 때의 문서 */
  const baseRef = useRef<{ step: Step; doc: ChoreoDoc } | null>(null);
  const goalRef = useRef<Goal | null>(null);
  const did = useEvent(() => {
    // 고른 사람들은 다음 단계에서 함께 옮긴다
    if (step !== "select") selection.clear();
    showCoach(null);
    aimOff(true);
    move("did");
  });

  /** 단계마다 무대를 보여 줄 때로 옮기고 가리킨다 */
  const watchedRef = useRef(false);
  const point = useEvent(() => {
    // 재생이 막 멈췄다: 되감지 않고 그대로 끝난다
    if (watchedRef.current) return;
    // 끌다 말고 다시 가리킬 때는 처음 것과 견준다
    if (baseRef.current?.step !== step) baseRef.current = { step, doc };
    view.flatten();
    if (step === "add") {
      // 대형 추가 버튼이 타임라인 가운데 선 가까이 보이게
      now.scrub(Math.max(0, formationTimes(doc)[last].end - 1800));
      aimAt(["add", "copy"], { tap: true });
    } else if (step === "play") {
      now.scrub(0);
      // 폰 가로에서 타임라인이 움직이는 사람들을 가리지 않게
      aimAt(["play"], { deck: "down", tap: true });
    } else if (step === "people") aimAt(["people", "add-dancer"], { tap: true });
    else if (step === "select") {
      showCoach({ kind: "frame" });
      aimAt(["coach-from"], { side: "top" });
    } else if (step !== "end") {
      const from = doc.formations[now.editIndex].positions;
      const ids = step === "drag" ? doc.dancers.slice(0, 1).map(({ id }) => id) : selection.ids;
      const key = [step, ...ids].join();
      // 덜 갔으면 같은 자리까지 이어서 끈다
      if (goalRef.current?.key !== key) {
        const to = planMove(from, ids, doc.stage);
        goalRef.current = { key, to, up: ids.some((id) => to[id]?.y < from[id]?.y) !== view.flipped };
      }
      const { to, up } = goalRef.current;
      showCoach({ kind: "move", from, to, held: false });
      // 가는 길을 가리지 않게 반대쪽에 앉는다
      aimAt([step === "drag" ? "dancer-0" : "dancer-on"], { side: up ? "bottom" : "top" });
    }
  });
  /** 끄는 동안 · 재생하는 동안 · 이름을 적는 동안에는 비켜 있는다 */
  const busy = holding || running || naming || sweeping;
  useEffect(() => {
    if (!on || praising || busy) return undefined;
    point();
    return undefined;
  }, [on, step, praising, busy, point]);
  // 끄는 동안 도우미는 끝낼 자리에 먼저 가 있는다
  const wait = useEvent(() => {
    if (!carrying && !sweeping) {
      showCoach(null);
      aimOff();
      return;
    }
    const goal = goalRef.current;
    if (goal && carrying) showCoach({ kind: "move", from: doc.formations[now.editIndex].positions, to: goal.to, held: true });
    aimAt(["coach-to"], { side: carrying && goal?.up ? "top" : "bottom" });
  });
  useEffect(() => {
    if (on && busy && !praising) wait();
  }, [on, busy, praising, wait]);

  useEffect(() => {
    const base = baseRef.current?.doc;
    if (!on || praising || busy || !base) return;
    const goal = goalRef.current;
    const carried = step === "drag" || step === "group";
    const done =
      step === "people"
        ? doc.dancers.length > base.dancers.length
        : step === "add"
          ? doc.formations.length > base.formations.length
          : step === "select"
            ? many
            : carried && goal != null && reached(doc.formations[now.editIndex].positions, goal.to);
    if (done) did();
    // 고른 것을 풀었다
    else if (step === "group" && !many) move("select");
    else if (carried && doc !== base) move("short");
  }, [on, praising, busy, step, doc, now.editIndex, many, did]);
  // 빈 곳을 바로 끌면 무대가 밀린다: 되돌려 놓고, 고르는 중이면 꾹 누르는 것부터라고 알려 준다
  const onStage = on && (step === "drag" || step === "select" || step === "group");
  const slid = useEvent(() => {
    const { zoom, x, y } = stageView.get();
    if (zoom !== 1 || (!x && !y)) return;
    stageView.reset();
    if (step === "select") move("short");
  });
  useEffect(() => {
    if (!onStage) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const leaveView = stageView.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(slid, BACK_MS);
    });
    return () => {
      leaveView();
      clearTimeout(timer);
    };
  }, [onStage, stageView, slid]);

  useEffect(() => {
    if (!praising) return undefined;
    const timer = setTimeout(() => move("next"), PRAISE_MS);
    return () => clearTimeout(timer);
  }, [praising]);

  /* 재생: 두 번째 대형에 다 모이면 멈춘다. 그 전에 멈춰도 끝난 것으로 친다 */
  const { time } = play;
  const arrive = formationTimes(doc)[1]?.arrive ?? 0;
  const pause = useEvent(() => play.pause());
  const watching = on && step === "play" && play.playing;
  useEffect(() => {
    if (!watching) {
      if (watchedRef.current) {
        watchedRef.current = false;
        did();
      }
      return undefined;
    }
    watchedRef.current = true;
    return time.subscribe(() => {
      if (time.get() >= arrive + AFTER_MS) pause();
    });
  }, [watching, time, arrive, pause, did]);

  const finish = useEvent(() => {
    windows.close("add", "dancers", "prompt");
    const seat = spotOf("seat-practice");
    if (seat) seat.measure((rect) => endPractice(rect, true));
    else endPractice(null, true);
  });
  useEffect(() => {
    if (on) setMet(true);
  }, [on, setMet]);
  // 연습하다 목록으로 나가면 거기서 끝난다
  const leave = useEvent(() => {
    if (on) endPractice(null, false);
  });
  useEffect(() => leave, [leave]);

  if (!on) return null;
  const done = step === "end" ? ORDER.length : ORDER.indexOf(step) + (praising ? 1 : 0);
  const note = praising ? k("잘했어요") : noteOf({ step, short, carrying, sweeping, running, naming, adding: windows.shown.add != null, listing: windows.shown.dancers != null });
  return { text: NAMES[step], note, clip: step === "select" || step === "group" ? "select" : null, done, count: ORDER.length, ended: step === "end", finish };
}

const NAMES: Record<Step, Words> = {
  drag: k("한 명 옮기기"),
  people: k("사람 추가"),
  add: k("대형 추가"),
  select: k("여러 명 고르기"),
  group: k("함께 옮기기"),
  play: k("재생"),
  end: k("연습 끝"),
};

type Moment = Record<"short" | "carrying" | "sweeping" | "running" | "naming" | "adding" | "listing", boolean> & { step: Step };
/** 바로 지금 할 일 하나 */
function noteOf({ step, short, carrying, sweeping, running, naming, adding, listing }: Moment): Words | null {
  if (carrying) return k("점선 자리에서 손 떼기");
  if (step === "drag") return short ? k("점선 자리까지 더 끌기") : k("1번을 누른 채 점선까지 끌기");
  if (step === "people") return naming ? k("이름 적고 확인 누르기") : listing ? k("댄서 추가 누르기") : k("인원 누르기");
  if (step === "add") return adding ? k("지금 대형 복제 누르기") : k("타임라인의 + 누르기");
  if (step === "select") return sweeping ? k("모두 감싸고 손 떼기") : short ? k("먼저 꾹 누른 다음 끌기") : k("빈 곳을 꾹 누른 채 끌기");
  if (step === "group") return short ? k("점선 자리까지 더 끌기") : k("고른 한 명을 점선까지 끌기");
  if (step === "play") return running ? k("두 대형 사이를 움직이는 중") : k("재생 버튼 누르기");
  return null;
}
