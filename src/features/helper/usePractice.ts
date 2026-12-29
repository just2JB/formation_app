import { useEffect, useReducer, useRef } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import { useSavedFlag, SETTINGS } from "@/lib/storage/useSavedSetting";
import { formationTimes } from "@/model/formationModel";
import { k, type Words } from "@/model/i18n";
import type { ChoreoDoc } from "@/model/types";
import type { EditorState } from "@/features/editor/hooks/useEditor";
import { aimAt, aimOff, endPractice, useHelper } from "./helper";
import { spotOf } from "./spots";

/** 끌기 → 대형 추가 → 다른 자리로 한 명 더 → 재생 → 끝 */
type Step = "drag" | "add" | "change" | "play" | "end";
const ORDER: Step[] = ["drag", "add", "change", "play"];
const NEXT: Record<Step, Step> = { drag: "add", add: "change", change: "play", play: "end", end: "end" };
/** 끌어야 하는 사람 (몇 번째인지) */
const WHO = { drag: 0, change: 3 } as const;

/** 한 단계를 마치고 다음을 가리키기까지 */
const PRAISE_MS = 900;
/** 두 대형 사이를 다 움직이고 나서 멈추기까지 */
const AFTER_MS = 700;
/** 이만큼은 옮겨야 옮긴 것이다 (무대 칸) */
const MOVED = 0.3;

/** 사람들의 자리가 달라졌는지 */
function moved(a: ChoreoDoc, b: ChoreoDoc, index: number) {
  const one = a.formations[index]?.positions ?? {};
  const two = b.formations[index]?.positions ?? {};
  return Object.keys(two).some((id) => one[id] && Math.hypot(one[id].x - two[id].x, one[id].y - two[id].y) >= MOVED);
}

export type Practice = {
  /** 지금 할 일 */
  text: Words;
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
  const [{ step, praising }, move] = useReducer(
    (now: { step: Step; praising: boolean }, act: "did" | "next") =>
      act === "did" ? { ...now, praising: true } : { step: NEXT[now.step], praising: false },
    { step: "drag", praising: false },
  );
  const { edits, now, play, selection, view, windows } = editor;
  const { doc } = edits;
  const holding = edits.held != null;
  const running = play.playing || play.counting;
  const last = doc.formations.length - 1;

  /** 단계를 시작할 때의 문서 */
  const baseRef = useRef<{ step: Step; doc: ChoreoDoc } | null>(null);
  const did = useEvent(() => {
    selection.clear();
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
      aimAt(["add", "copy"]);
    } else if (step === "play") {
      now.scrub(0);
      // 폰 가로에서 타임라인이 움직이는 사람들을 가리지 않게
      aimAt(["play"], { deck: "down" });
    } else if (step !== "end") aimAt([`dancer-${WHO[step]}`], { pull: 22, side: step === "drag" ? "top" : "bottom" });
  });
  /** 끄는 동안 · 재생하는 동안에는 비켜 있는다 */
  const busy = holding || running;
  useEffect(() => {
    if (!on || praising || busy) return undefined;
    point();
    return undefined;
  }, [on, step, praising, busy, point]);
  useEffect(() => {
    if (on && busy) aimOff();
  }, [on, busy]);

  useEffect(() => {
    const base = baseRef.current?.doc;
    if (!on || praising || busy || !base) return;
    if (step === "add" ? doc.formations.length > base.formations.length : (step === "drag" || step === "change") && moved(base, doc, now.editIndex)) did();
  }, [on, praising, busy, step, doc, now.editIndex, did]);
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
    windows.close("add");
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
  return { text: textOf(step, windows.shown.add != null, running), done, count: ORDER.length, ended: step === "end", finish };
}

function textOf(step: Step, adding: boolean, running: boolean): Words {
  if (step === "drag") return k("1번을 끌어서 옮기기");
  if (step === "add") return adding ? k("지금 대형 복제 누르기") : k("대형 추가 누르기");
  if (step === "change") return k("다른 자리로 한 명 더 옮기기");
  if (step === "play") return running ? k("두 대형 사이를 움직이는 중") : k("재생 누르기");
  return k("연습 끝");
}
