import { useEffect, type ComponentRef, type RefObject } from "react";
import type { ScrollView, View } from "react-native";
import { useLatest } from "@/lib/hooks/useLatest";
import { SNAP_STEP } from "@/model/formationModel";
import type { ShortcutContext, StageMouse, TimelineWheel } from "./pointerInput";

/** 휠 한 칸의 크기 (줄 · 쪽 단위로 오는 브라우저) */
const wheelUnit = (e: WheelEvent) => (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);

/** 웹 FormationStage.jsx 휠 · 오른쪽 버튼. 페이지가 같이 스크롤되지 않도록 passive: false 로 직접 단다 */
export function useStageMouse(ref: RefObject<ComponentRef<typeof View> | null>, on: StageMouse): void {
  const onRef = useLatest(on);
  useEffect(() => {
    const el = ref.current as unknown as HTMLElement | null;
    if (!el) return undefined;
    const local = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = wheelUnit(e);
      if (e.ctrlKey || e.metaKey) onRef.current.zoomAt(Math.exp(-e.deltaY * unit * 0.01), ...local(e));
      else onRef.current.panBy(-e.deltaX * unit, -e.deltaY * unit);
    };
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      // 터치로 꾹 누르기는 영역 고르기 (메뉴 없음)
      if ((e as PointerEvent).pointerType === "touch") return;
      onRef.current.context(...local(e), e.pageX, e.pageY);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("contextmenu", onContext);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("contextmenu", onContext);
    };
  }, [ref, onRef]);
}

/** 웹 FormationTimeline.jsx onWheel */
export function useTimelineWheel(ref: RefObject<ComponentRef<typeof ScrollView> | null>, on: TimelineWheel): void {
  const onRef = useLatest(on);
  useEffect(() => {
    const el = ref.current?.getScrollableNode() as HTMLElement | undefined;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent) => {
      const unit = wheelUnit(e);
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        onRef.current.zoomBy(Math.exp(-e.deltaY * unit * 0.01));
        return;
      }
      e.preventDefault();
      const by = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      onRef.current.scrollTo(el.scrollLeft + by * unit);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [ref, onRef]);
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable));
}

/** 간격 단축키 한 번에 좁히기 · 넓히기 배율 */
const SPACING_IN = 0.9;

/** 웹 useEditorShortcuts.js 이식 */
export function useEditorShortcuts(ctx: RefObject<ShortcutContext | null>): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const c = ctx.current;
      // 창이 떠 있으면 그 창이 먼저
      if (!c || isTyping(event.target) || document.querySelector('[aria-modal="true"]')) return;
      const mod = event.ctrlKey || event.metaKey;
      // 한글 자판이면 key 가 'ㅋ' 처럼 나오므로 글자 단축키는 자판 위치(code)로 본다
      const key = event.code?.startsWith("Key") ? event.code.slice(3).toLowerCase() : event.key.toLowerCase();
      // 관객 방향을 뒤집어 보고 있으면 화살표도 화면 방향에 맞춘다
      const arrow = () => {
        const step = (event.shiftKey ? SNAP_STEP : 0.1) * (c.flipped ? -1 : 1);
        return [
          key === "arrowleft" ? -step : key === "arrowright" ? step : 0,
          key === "arrowup" ? -step : key === "arrowdown" ? step : 0,
        ] as const;
      };
      const isArrow = key.startsWith("arrow");
      const isDelete = key === "delete" || key === "backspace";
      let act: (() => void) | null = null;

      if (key === " " && !mod) act = event.repeat ? () => {} : c.togglePlay;
      else if ((key === "[" || key === "]") && !mod) act = () => c.changeSpacing(key === "[" ? SPACING_IN : 1 / SPACING_IN);
      else if (key === "home" && !mod) act = c.rewind;
      else if (mod && key === "z" && !event.shiftKey) act = () => c.editMode && c.undo();
      else if (mod && (key === "y" || key === "z")) act = () => c.editMode && c.redo();
      else if (mod && key === "c" && c.selected.length > 0 && c.stageEditable) act = c.copy;
      else if (mod && key === "v" && c.hasClipboard && c.stageEditable) act = c.paste;
      else if (mod && key === "a") act = () => c.select(c.doc.dancers.map((d) => d.id));
      else if (mod) return;
      else if (key === "escape" && c.markMode) act = () => (c.selectedMarkId ? c.selectMark(null) : c.stopMarking());
      else if (isArrow && c.markMode && c.selectedMarkId) act = () => c.nudgeMark(...arrow());
      else if (isDelete && c.markMode && c.selectedMarkId) act = c.removeMark;
      else if (key === "escape") act = () => (c.focusMode && c.selected.length === 0 ? c.exitFocus() : c.select([]));
      else if (isDelete && c.selected.length > 0) act = () => c.removeSelected(c.selected);
      else if (isArrow && c.selected.length > 0 && c.stageEditable) act = () => c.nudge(...arrow());
      // 아무도 안 골랐으면 좌우 화살표로 대형 넘기기 (이동 중이면 앞뒤 대형으로)
      else if (key === "arrowleft") act = () => c.selectFormation(c.currentIndex - 1);
      else if (key === "arrowright") act = () => c.selectFormation(c.moving ? c.currentIndex : c.currentIndex + 1);

      if (!act) return;
      // 버튼에 초점이 있어도 그 버튼을 누르지 않게 먼저 받아 여기서 끝낸다
      event.preventDefault();
      event.stopPropagation();
      act();
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [ctx]);
}
