import { useCallback, useMemo, useReducer } from "react";

/**
 * 되돌리기/다시 하기 기록.
 *
 * - commit(doc): 바뀐 문서를 기록에 남긴다.
 * - preview(doc): 드래그 중처럼 잠깐 바뀌는 값. 기록에 남기지 않는다.
 * - finishPreview(before): 드래그가 끝나면 시작 전 문서를 한 칸으로 남긴다.
 * - reset(doc): 처음 불러올 때 / 최신본으로 바꿀 때 기록을 비운다.
 */
const HISTORY_LIMIT = 100;

function pushPast(past, doc) {
  const next = [...past, doc];
  return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
}

function reducer(state, action) {
  switch (action.type) {
    case "reset":
      return { past: [], present: action.doc, future: [] };
    case "commit":
      if (action.doc === state.present) return state;
      return { past: pushPast(state.past, state.present), present: action.doc, future: [] };
    case "preview":
      return { ...state, present: action.doc };
    case "finishPreview":
      if (!action.before || action.before === state.present) return state;
      return { past: pushPast(state.past, action.before), present: state.present, future: [] };
    case "undo": {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future],
      };
    }
    case "redo": {
      if (state.future.length === 0) return state;
      const [next, ...rest] = state.future;
      return { past: pushPast(state.past, state.present), present: next, future: rest };
    }
    default:
      return state;
  }
}

export default function useEditorHistory(initialDoc) {
  const [state, dispatch] = useReducer(reducer, {
    past: [],
    present: initialDoc,
    future: [],
  });

  const reset = useCallback((doc) => dispatch({ type: "reset", doc }), []);
  const commit = useCallback((doc) => dispatch({ type: "commit", doc }), []);
  const preview = useCallback((doc) => dispatch({ type: "preview", doc }), []);
  const finishPreview = useCallback((before) => dispatch({ type: "finishPreview", before }), []);
  const undo = useCallback(() => dispatch({ type: "undo" }), []);
  const redo = useCallback(() => dispatch({ type: "redo" }), []);

  return useMemo(
    () => ({
      doc: state.present,
      canUndo: state.past.length > 0,
      canRedo: state.future.length > 0,
      reset,
      commit,
      preview,
      finishPreview,
      undo,
      redo,
    }),
    [state, reset, commit, preview, finishPreview, undo, redo],
  );
}
