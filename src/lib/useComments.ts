import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addComment, deleteComment, fetchComments, type FormationComment } from "@/api/choreography";
import { errorMessage } from "@/api/client";
import { blockAuthor, reportComment } from "@/api/moderation";

type Options = {
  id: string;
  /** 클라우드 대형을 열었고 로그인해 있을 때만 */
  enabled: boolean;
  /** 방금 만든 대형에도 남길 수 있게 먼저 저장한다 (서버는 저장된 대형에만 댓글을 받는다) */
  flushSave: () => Promise<boolean>;
};

/** 클라우드 대형의 댓글. 문서와 따로 저장돼서 보기만 하는 사람도 남길 수 있다 (웹 useFormationComments.js) */
export function useComments({ id, enabled, flushSave }: Options) {
  const [list, setList] = useState<FormationComment[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** 쓰다가 창을 닫아도 남는 글: 대형 id → 글 */
  const drafts = useRef(new Map<string, string>());
  /** 받는 사이 남기거나 지웠으면 그 답은 옛것이다 */
  const turn = useRef(0);

  const load = useCallback(async () => {
    turn.current += 1;
    const mine = turn.current;
    try {
      const next = await fetchComments(id);
      if (mine !== turn.current) return;
      setList(next);
      setProblem(null);
    } catch (error) {
      if (mine === turn.current) setProblem(errorMessage(error, "댓글을 불러오지 못했어요."));
    }
  }, [id]);
  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);

  const add = useCallback(
    async (formationId: string, text: string) => {
      await flushSave();
      const comment = await addComment(id, formationId, text);
      turn.current += 1;
      setList((now) => [...(now ?? []), comment]);
    },
    [id, flushSave],
  );
  /** 지우거나 신고한 댓글을 목록에서 뺀다 */
  const drop = useCallback(async (commentId: string, work: (id: string, commentId: string) => Promise<void>) => {
    await work(id, commentId);
    turn.current += 1;
    setList((now) => now?.filter((c) => c._id !== commentId) ?? null);
  }, [id]);
  const remove = useCallback((commentId: string) => drop(commentId, deleteComment), [drop]);
  const report = useCallback((commentId: string) => drop(commentId, reportComment), [drop]);
  /** 그 사람의 다른 댓글도 서버가 빼고 준다 */
  const block = useCallback(
    async (commentId: string) => {
      await drop(commentId, blockAuthor);
      await load();
    },
    [drop, load],
  );

  /** 댓글이 있는 대형 (타임라인의 점) */
  const commented = useMemo<ReadonlySet<string>>(() => new Set(list?.map((c) => c.formationId)), [list]);
  return useMemo(
    () => ({ list, problem, load, add, remove, report, block, commented, drafts }),
    [list, problem, load, add, remove, report, block, commented],
  );
}

export type Comments = ReturnType<typeof useComments>;
