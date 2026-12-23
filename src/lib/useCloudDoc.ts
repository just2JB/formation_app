import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createBackup, deleteBackup, fetchBackups, fetchChoreography, restoreBackup } from "@/api/choreography";
import { errorMessage, statusOf } from "@/api/client";
import type { BackupSource } from "@/components/BackupPanel";
import { isCloudId, reconcile } from "@/model/cloudDraft";
import { useAuth } from "./AuthContext";
import {
  changeKept,
  dropKept,
  keepDraft,
  readKept,
  sendKept,
  toKept,
  withServer,
  type CloudDoc,
  type KeptDoc,
} from "./cloudChoreo";
import { askChoice, tell } from "./dialogs";
import { SaveError, toSaveError } from "./saveError";

/** loading 여는 중 · signin 로그인해야 볼 수 있다 · ready · error 못 열었다 */
export type CloudPhase = "loading" | "signin" | "ready" | "error";

type Options = {
  id: string;
  /** 문서를 화면에 올린다. unsaved: 서버에 아직 없는 변경이 들어 있다 */
  show: (doc: CloudDoc, unsaved: boolean) => void;
  /** 지금 화면의 문서와, 저장하지 않은 변경이 있는지 */
  peek: () => { doc: unknown; edited: boolean };
  /** 막혔던 저장을 다시 해 본다 */
  retry: () => void;
};

/**
 * 클라우드 대형 하나를 열고 저장한다 (기기 대형이면 아무것도 하지 않는다).
 * - 열 때: 기기에 남은 모습이 있으면 바로 보여 주고, 서버의 지금 모습을 받아 맞춘다.
 * - 저장할 때: 기기에 먼저 남기고 서버에 보낸다. 연결이 끊겨도 고친 것이 남는다.
 * - 다른 사람이 먼저 고쳤으면: 최신본을 볼지, 서버 것을 백업해 두고 내 것으로 저장할지 묻는다.
 */
export function useCloudDoc({ id, show, peek, retry }: Options) {
  const cloud = isCloudId(id);
  const { user, ready } = useAuth();
  // 편집하는 사이 로그인이 풀려도, 고친 것은 처음 연 사람의 것으로 남긴다
  const [owner, setOwner] = useState<string | null>(user?._id ?? null);
  if (!owner && user) setOwner(user._id);

  const [phase, setPhase] = useState<CloudPhase>("loading");
  const [problem, setProblem] = useState("");
  const [canEdit, setCanEdit] = useState(!cloud);
  /** 팀 대형이면 그 팀. 서버에서 받은 뒤에 안다 */
  const [teamId, setTeamId] = useState<string | null>(null);

  const actions = useRef({ show, peek, retry });
  actions.current = { show, peek, retry };
  /** 기기 사본이 없을 때 쓸 바탕. 처음 연 뒤에 생긴다 (지금 버전은 기기 사본이 안다) */
  const base = useRef<Pick<KeptDoc, "version" | "canEdit"> | null>(null);
  const checking = useRef<Promise<void> | null>(null);
  const conflicted = useRef(false);
  const alive = useRef(true);

  const accept = useCallback((next: Pick<KeptDoc, "version" | "canEdit">) => {
    base.current = { version: next.version, canEdit: next.canEdit };
    conflicted.current = false;
    if (alive.current) setCanEdit(next.canEdit);
  }, []);

  /** 서버 것으로 화면을 바꾼다. 판단한 자리에서 바로 보여 준다: 기다렸다 바꾸면 그사이 고친 것이 사라진다 */
  const takeServer = useCallback(
    async (next: KeptDoc) => {
      accept(next);
      if (alive.current) {
        actions.current.show(next.doc, false);
        setPhase("ready");
      }
      if (owner) await changeKept(owner, id, () => next);
    },
    [accept, id, owner],
  );

  const askConflict = useCallback(() => {
    if (!alive.current) return;
    askChoice("다른 사람이 이 대형을 먼저 수정했어요", "최신본을 보면 내가 바꾼 내용은 사라져요. 내 것으로 저장하면 지금 서버에 있는 모습은 백업에 남아요.", [
      { text: "최신본 보기", onPress: () => void resolveRef.current("latest") },
      { text: "내 것으로 저장", onPress: () => void resolveRef.current("mine") },
      { text: "나중에", cancel: true },
    ]);
  }, []);
  const onConflict = useCallback(() => {
    if (conflicted.current) return;
    conflicted.current = true;
    askConflict();
  }, [askConflict]);

  /** 서버의 지금 모습을 받아 화면과 맞춘다 */
  const check = useCallback(
    (who: string): Promise<void> => {
      checking.current ??= withServer(who, id, async () => {
        const { choreography, canEdit: editable } = await fetchChoreography(id);
        const server = toKept(choreography, editable);
        const kept = await readKept(who, id).catch(() => null);
        if (!alive.current) return;
        setTeamId(choreography.teamId);
        const { version, sent } = kept ?? { version: base.current?.version ?? -1, sent: [] };
        const what = reconcile(base.current ? { version, sent, ...actions.current.peek() } : null, server);
        if (what === "server") await takeServer(server);
        else if (what === "conflict") onConflict();
        else {
          accept(server);
          if (kept) {
            await changeKept(who, id, (now) => {
              const last = now ?? kept;
              return last.version === server.version && last.canEdit === editable
                ? last
                : { ...last, version: server.version, canEdit: editable };
            });
          }
        }
        if (alive.current) setPhase("ready");
      }).finally(() => {
        checking.current = null;
      });
      return checking.current;
    },
    [id, accept, takeServer, onConflict],
  );

  const signedInAs = useRef(user?._id);
  signedInAs.current = user?._id;
  const save = useCallback(
    async (doc: unknown) => {
      if (!owner || !base.current) throw new SaveError("error");
      const stored = await keepDraft(owner, id, doc as CloudDoc, base.current);
      // 다른 사람으로 로그인했으면 그 사람 이름으로 보내지 않는다
      if (signedInAs.current !== owner) throw new SaveError("signin");
      if (conflicted.current) throw new SaveError("conflict");
      try {
        const kept = await sendKept(owner, id);
        if (kept) accept(kept);
      } catch (error) {
        const failed = toSaveError(error);
        if (failed.kind === "conflict") onConflict();
        // 기기에도 못 남겼으면 '기기에만 저장됨'이라고 하지 않는다
        throw failed.kind === "offline" && !stored ? new SaveError("error") : failed;
      }
    },
    [id, owner, accept, onConflict],
  );
  /** 앞의 저장이 가는 중일 때 (useAutosave keep) */
  const keep = useCallback(
    (doc: unknown, leaving: boolean) => {
      if (!owner || !base.current) return;
      void keepDraft(owner, id, doc as CloudDoc, base.current);
      if (leaving && signedInAs.current === owner) void sendKept(owner, id).catch(() => {});
    },
    [id, owner],
  );

  const resolve = useCallback(
    async (choice: "latest" | "mine") => {
      if (!owner) return;
      try {
        await withServer(owner, id, async () => {
          if (choice === "mine") await createBackup(id, "앱에서 덮어쓰기 전");
          const { choreography, canEdit: editable } = await fetchChoreography(id);
          const server = toKept(choreography, editable);
          if (choice === "latest") {
            await takeServer(server);
            return;
          }
          accept(server);
          await changeKept(owner, id, (now) => ({
            ...(now ?? { ...server, doc: actions.current.peek().doc as CloudDoc, edited: true }),
            version: server.version,
            canEdit: editable,
          }));
          actions.current.retry();
        });
      } catch (error) {
        tell(errorMessage(error, "대형을 불러오지 못했어요."));
      }
    },
    [id, owner, takeServer, accept],
  );
  const resolveRef = useRef(resolve);
  resolveRef.current = resolve;

  const open = useCallback(async () => {
    if (!owner) return;
    if (!base.current) setPhase("loading");
    const kept = base.current ? null : await readKept(owner, id).catch(() => null);
    if (!alive.current) return;
    if (kept) {
      accept(kept);
      actions.current.show(kept.doc, kept.edited);
      setPhase("ready");
    }
    try {
      await check(owner);
    } catch (error) {
      if (!alive.current) return;
      const status = statusOf(error);
      // 지워졌거나 볼 수 없게 됐다: 고친 것이 없으면 사본도 치운다
      const lost = status === 404 || status === 403;
      if (lost && !actions.current.peek().edited) await dropKept(owner, id).catch(() => {});
      if (base.current && !lost) return; // 기기에 남은 모습으로 계속 쓴다
      if (base.current && actions.current.peek().edited) return; // 저장할 때 까닭을 알린다
      setProblem(errorMessage(error, "대형을 불러오지 못했어요."));
      setPhase(status === 401 ? "signin" : "error");
    }
  }, [id, owner, check, accept]);

  useEffect(() => {
    alive.current = true;
    if (cloud) void open();
    return () => {
      alive.current = false;
    };
  }, [cloud, open]);

  // 로그인이 풀렸다가 다시 로그인하면 이어서 저장한다
  const signedIn = Boolean(user);
  const wasSignedIn = useRef(signedIn);
  useEffect(() => {
    const back = signedIn && !wasSignedIn.current;
    wasSignedIn.current = signedIn;
    if (!cloud || !back) return;
    if (base.current) actions.current.retry();
    else void open();
  }, [cloud, signedIn, open]);

  const backups = useMemo<BackupSource>(
    () => ({
      list: async () =>
        (await fetchBackups(id)).map((b) => ({
          id: b._id,
          kind: b.kind,
          label: b.label,
          createdAt: new Date(b.createdAt).getTime(),
          dancerCount: b.dancerCount,
          formationCount: b.formationCount,
          by: b.createdByName,
        })),
      save: (label) => createBackup(id, label),
      remove: (b) => deleteBackup(id, b.id),
      restore: async (b) => {
        if (!owner) return;
        try {
          await withServer(owner, id, async () => {
            const version = (await readKept(owner, id).catch(() => null))?.version ?? base.current?.version ?? -1;
            await takeServer(toKept(await restoreBackup(id, b.id, version), true));
          });
        } catch (error) {
          if (statusOf(error) === 409) {
            throw new Error("다른 사람이 먼저 수정했어요. 대형을 다시 연 뒤 시도해 주세요.");
          }
          throw error;
        }
      },
    }),
    [id, owner, takeServer],
  );

  return {
    cloud,
    owner,
    phase: cloud && ready && !owner ? ("signin" as const) : phase,
    problem,
    canEdit,
    teamId,
    /** 지금 서버에서 다른 것(댓글 · 팀원)도 받을 수 있는지 */
    online: cloud && phase === "ready" && signedIn,
    save,
    keep,
    reopen: open,
    askConflict,
    backups,
  };
}
