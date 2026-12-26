import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createBackup, deleteBackup, fetchBackups, fetchChoreography, restoreBackup } from "@/api/choreography";
import { errorMessage, statusOf } from "@/api/client";
import { useAuth } from "@/lib/account/AuthContext";
import { changeKept, dropKept, keepDraft, readKept, sendKept, toKept, withServer, type KeptDoc } from "@/lib/cloud/cloudChoreo";
import { SaveError, toSaveError } from "@/lib/cloud/saveError";
import { askChoice, tell } from "@/lib/dialogs";
import { useLatest } from "@/lib/hooks/useLatest";
import { BEFORE_KEEP_LABEL } from "@/model/backups";
import { reconcile } from "@/model/cloudDraft";
import { t } from "@/model/i18n";
import type { ChoreoDoc } from "@/model/types";
import type { BackupSource, OpenedCloud } from "../types";

type Base = Pick<KeptDoc, "version" | "canEdit">;
/** 기기 대형: 이 훅은 아무것도 하지 않는다 */
const ON_DEVICE: Base = { version: -1, canEdit: true };

type Options = {
  id: string;
  /** 연 때의 모습 (기기 대형이면 null) */
  opened: OpenedCloud | null;
  /** 서버 것으로 화면을 바꾼다 */
  show: (doc: ChoreoDoc) => void;
  /** 지금 화면의 문서와, 저장하지 않은 변경이 있는지 */
  peek: () => { doc: unknown; edited: boolean };
  /** 막혔던 저장을 다시 해 본다 */
  retry: () => void;
  /** 고칠 수 있는지가 달라졌다 */
  onCanEdit: (canEdit: boolean) => void;
  /** 지워졌거나 더는 볼 수 없는 대형이다 */
  onLost?: (problem: string) => void;
};

/**
 * 열어 둔 클라우드 대형을 서버와 맞추고 저장한다.
 * - 기기에 남은 모습으로 열었으면: 서버의 지금 모습을 받아 맞춘다.
 * - 저장할 때: 기기에 먼저 남기고 서버에 보낸다. 연결이 끊겨도 고친 것이 남는다.
 * - 다른 사람이 먼저 고쳤으면: 최신본을 볼지, 서버 것을 백업해 두고 내 것으로 저장할지 묻는다.
 */
export function useCloudDoc({ id, opened, show, peek, retry, onCanEdit, onLost }: Options) {
  const { user } = useAuth();
  const owner = opened?.owner ?? null;
  const [teamId, setTeamId] = useState(opened?.teamId ?? null);

  const actionsRef = useLatest({ show, peek, retry, onCanEdit, onLost });
  const signedInAsRef = useLatest(user?._id);
  /** 기기 사본이 없을 때 쓸 바탕 (지금 버전은 기기 사본이 안다) */
  const baseRef = useRef<Base>(opened ?? ON_DEVICE);
  const conflictedRef = useRef(false);
  const aliveRef = useRef(true);

  const accept = useCallback(
    (next: Base) => {
      baseRef.current = { version: next.version, canEdit: next.canEdit };
      conflictedRef.current = false;
      if (aliveRef.current) actionsRef.current.onCanEdit(next.canEdit);
    },
    [actionsRef],
  );

  /** 서버 것으로 화면을 바꾼다. 판단한 자리에서 바로 보여 준다: 기다렸다 바꾸면 그사이 고친 것이 사라진다 */
  const takeServer = useCallback(
    async (next: KeptDoc) => {
      accept(next);
      if (aliveRef.current) actionsRef.current.show(next.doc);
      if (owner) await changeKept(owner, id, () => next);
    },
    [accept, id, owner, actionsRef],
  );

  const resolve = useCallback(
    async (choice: "latest" | "mine") => {
      if (!owner) return;
      try {
        await withServer(owner, id, async () => {
          if (choice === "mine") await createBackup(id, String(BEFORE_KEEP_LABEL));
          const { choreography, canEdit: editable } = await fetchChoreography(id);
          const server = toKept(choreography, editable);
          if (choice === "latest") {
            await takeServer(server);
            return;
          }
          accept(server);
          await changeKept(owner, id, (now) => ({
            ...(now ?? { ...server, doc: actionsRef.current.peek().doc as ChoreoDoc, edited: true }),
            version: server.version,
            canEdit: editable,
          }));
          actionsRef.current.retry();
        });
      } catch (error) {
        tell(errorMessage(error, t("대형을 불러오지 못했어요.")));
      }
    },
    [id, owner, takeServer, accept, actionsRef],
  );

  const askConflict = useCallback(() => {
    if (!aliveRef.current) return;
    askChoice(t("다른 사람이 이 대형을 먼저 수정했어요"), t("최신본을 보면 내가 바꾼 내용은 사라져요. 내 것으로 저장하면 지금 서버에 있는 모습은 백업에 남아요."), [
      { text: t("최신본 보기"), onPress: () => void resolve("latest") },
      { text: t("내 것으로 저장"), onPress: () => void resolve("mine") },
      { text: t("나중에"), cancel: true },
    ]);
  }, [resolve]);
  const onConflict = useCallback(() => {
    if (conflictedRef.current) return;
    conflictedRef.current = true;
    askConflict();
  }, [askConflict]);

  const save = useCallback(
    async (doc: unknown) => {
      if (!owner) throw new SaveError("error");
      const stored = await keepDraft(owner, id, doc as ChoreoDoc, baseRef.current);
      // 다른 사람으로 로그인했으면 그 사람 이름으로 보내지 않는다
      if (signedInAsRef.current !== owner) throw new SaveError("signin");
      if (conflictedRef.current) throw new SaveError("conflict");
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
    [id, owner, accept, onConflict, signedInAsRef],
  );
  /** 앞의 저장이 가는 중일 때 (useAutosave keep) */
  const keep = useCallback(
    (doc: unknown, leaving: boolean) => {
      if (!owner) return;
      void keepDraft(owner, id, doc as ChoreoDoc, baseRef.current);
      if (leaving && signedInAsRef.current === owner) void sendKept(owner, id).catch(() => {});
    },
    [id, owner, signedInAsRef],
  );

  /** 서버의 지금 모습을 받아 화면과 맞춘다 */
  const check = useCallback(
    (who: string) =>
      withServer(who, id, async () => {
        const { choreography, canEdit: editable } = await fetchChoreography(id);
        const server = toKept(choreography, editable);
        const kept = await readKept(who, id).catch(() => null);
        if (!aliveRef.current) return;
        setTeamId(choreography.teamId);
        const { version, sent } = kept ?? { version: baseRef.current.version, sent: [] };
        const what = reconcile({ version, sent, ...actionsRef.current.peek() }, server);
        if (what === "server") return takeServer(server);
        if (what === "conflict") return onConflict();
        accept(server);
        if (!kept) return undefined;
        await changeKept(who, id, (now) => {
          const last = now ?? kept;
          return last.version === server.version && last.canEdit === editable
            ? last
            : { ...last, version: server.version, canEdit: editable };
        });
        return undefined;
      }),
    [id, accept, takeServer, onConflict, actionsRef],
  );

  // 방금 서버에서 받은 것이면 다시 묻지 않는다
  const fresh = opened?.fresh ?? false;
  useEffect(() => {
    aliveRef.current = true;
    if (owner && !fresh) {
      check(owner).catch(async (error) => {
        // 연결이 끊겼으면 기기에 남은 모습으로 계속 쓴다. 고친 것이 있으면 저장할 때 까닭을 알린다
        const status = statusOf(error);
        if ((status !== 404 && status !== 403) || !aliveRef.current || actionsRef.current.peek().edited) return;
        await dropKept(owner, id).catch(() => {});
        if (aliveRef.current) actionsRef.current.onLost?.(errorMessage(error, t("대형을 불러오지 못했어요.")));
      });
    }
    return () => {
      aliveRef.current = false;
    };
  }, [id, owner, fresh, check, actionsRef]);

  // 로그인이 풀렸다가 다시 로그인하면 이어서 저장한다
  const signedIn = Boolean(user);
  const wasSignedInRef = useRef(signedIn);
  useEffect(() => {
    const back = signedIn && !wasSignedInRef.current;
    wasSignedInRef.current = signedIn;
    if (owner && back) actionsRef.current.retry();
  }, [owner, signedIn, actionsRef]);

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
            const version = (await readKept(owner, id).catch(() => null))?.version ?? baseRef.current.version;
            await takeServer(toKept(await restoreBackup(id, b.id, version), true));
          });
        } catch (error) {
          if (statusOf(error) === 409) {
            throw new Error(t("다른 사람이 먼저 수정했어요. 대형을 다시 연 뒤 시도해 주세요."));
          }
          throw error;
        }
      },
    }),
    [id, owner, takeServer],
  );

  return { teamId, save, keep, askConflict, backups };
}
