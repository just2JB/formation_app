import { useRouter } from "expo-router";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { errorMessage } from "@/api/client";
import { dropKept } from "@/lib/cloud/cloudChoreo";
import { deleteInCloud, saveToDevice } from "@/lib/cloud/cloudCopy";
import type { SaveFailure } from "@/lib/cloud/saveError";
import { askChoice, tell } from "@/lib/dialogs";
import { useEvent } from "@/lib/hooks/useEvent";
import { useLeave } from "@/lib/hooks/useLeave";
import { NO_AUDIO } from "@/lib/storage/localAudio";
import { listBackups, type BackupEntry } from "@/lib/storage/localBackups";
import {
  deleteChoreography,
  deleteVersion,
  restoreVersion,
  saveChoreography,
  saveVersion,
} from "@/lib/storage/localChoreo";
import { pickDoc } from "@/model/formationModel";
import { k, t, type Words } from "@/model/i18n";
import type { ChoreoDoc, LinkedAudio } from "@/model/types";
import type { BackupSource, OpenedDoc } from "../types";
import { SAVE_LABEL, isStuck, useAutosave, type SaveState } from "./useAutosave";
import { useCloudDoc } from "./useCloudDoc";
import type { Edits } from "./useEdits";

/** 바뀐 뒤 이만큼 멈추면 저장한다 */
const DEVICE_SAVE_MS = 400;
const CLOUD_SAVE_MS = 1000;
/** 연결이 끊겨 못 보낸 저장을 다시 해 보는 간격 */
const CLOUD_RETRY_MS = 10000;

/** 저장이 막힌 까닭 */
const SAVE_HELP: Record<SaveFailure, Words> = {
  error: k("저장하지 못했어요."),
  offline: k("서버에 연결하지 못했어요. 고친 내용은 이 기기에 남아 있고, 연결되면 저절로 저장돼요."),
  signin: k("로그인이 풀렸어요. 고친 내용은 이 기기에 남아 있고, 다시 로그인하면 저장돼요."),
  conflict: k("다른 사람이 이 대형을 먼저 수정했어요."),
  denied: k("이 대형을 편집할 권한이 없어졌어요. 고친 내용은 기기 대형으로 남길 수 있어요."),
  gone: k("클라우드에서 지워진 대형이에요. 고친 내용은 기기 대형으로 남길 수 있어요."),
  invalid: k("저장할 수 없는 내용이 있거나 대형이 너무 커요. 대형 수나 메모를 줄인 뒤 다시 저장해 주세요."),
};

type Options = {
  id: string;
  opened: OpenedDoc;
  edits: Edits;
  /** 기기 대형에 연결한 음원 (문서와 함께 저장한다) */
  device: LinkedAudio;
  /** 화면의 문서를 통째로 바꾼다 (백업으로 되돌릴 때 · 서버에 더 새것이 있을 때) */
  onShow: (doc: ChoreoDoc, device: LinkedAudio) => void;
  onCanEdit: (canEdit: boolean) => void;
  /** 클라우드에서 지워졌거나 더는 볼 수 없는 대형이다 */
  onLost?: (problem: string) => void;
};

export type Save = ReturnType<typeof useSave>;
export type SaveNotice = Save["notice"];

/** 저장: 저절로 저장하기, 막혔을 때 풀기, 백업, 대형 지우기. 기기 대형과 클라우드 대형을 같은 모양으로 다룬다 */
export function useSave({ id, opened, edits, device, onShow, onCanEdit, onLost }: Options) {
  const router = useRouter();
  const leave = useLeave();
  const { doc } = edits;
  const owner = opened.cloud?.owner ?? null;
  const onDevice = !opened.cloud;

  /** 클라우드로 보내는 방법 (아래 useCloudDoc 이 만든다) */
  const cloudRef = useRef<Pick<ReturnType<typeof useCloudDoc>, "save" | "keep"> | null>(null);
  const { state, markLoaded, saveNow, flushSave, keepLatest, peek } = useAutosave({
    id,
    doc,
    extra: device,
    unsaved: opened.cloud?.edited,
    save: (docId, next, audio) =>
      onDevice ? saveChoreography(docId, { ...(next as ChoreoDoc), ...audio }) : cloudRef.current!.save(next),
    keep: onDevice ? undefined : (_, next, leaving) => cloudRef.current?.keep(next, leaving),
    delayMs: onDevice ? DEVICE_SAVE_MS : CLOUD_SAVE_MS,
    retryMs: onDevice ? undefined : CLOUD_RETRY_MS,
    // 끄는 중(사람 · 곡선 · 마킹 · 방향 원 · 대형 길이)엔 저장을 미룬다
    paused: edits.held != null,
  });
  const show = useEvent((next: ChoreoDoc, linked: LinkedAudio = NO_AUDIO) => {
    onShow(next, linked);
    markLoaded(next, linked);
  });
  const cloud = useCloudDoc({
    id,
    opened: opened.cloud,
    show,
    peek,
    retry: () => void saveNow(),
    onCanEdit,
    onLost,
  });
  useLayoutEffect(() => {
    cloudRef.current = cloud;
  });

  /** 더 저장할 것이 없는 것으로 친다 (지운 대형이 화면을 떠날 때 되살아나지 않게) */
  const settle = useEvent(() => markLoaded(doc, device));
  const keepOnDevice = useEvent(async () => {
    if (!owner) return;
    try {
      await saveToDevice(owner, id, doc.title, doc);
      await dropKept(owner, id);
    } catch {
      tell(t("기기에 저장하지 못했어요."));
      return;
    }
    settle();
    tell(t("기기 대형으로 저장했어요."));
    leave();
  });
  const removeDoc = useEvent(async () => {
    // 저장 전인 변경이 남아 있으면 화면을 떠날 때 저장되면서 지운 대형이 되살아난다
    await flushSave();
    try {
      if (onDevice) await deleteChoreography(id);
      else if (owner) await deleteInCloud(owner, id);
    } catch (error) {
      tell(errorMessage(error, t("대형을 지우지 못했어요.")));
      return;
    }
    settle();
    leave();
  });

  /** 위 막대와 백업 창에 보일 저장 상태. fix: 막혔을 때 할 수 있는 일 */
  const { askConflict } = cloud;
  const notice = useMemo(() => {
    const fix =
      state === "conflict"
        ? { label: t("고르기"), run: askConflict }
        : state === "signin"
          ? { label: t("로그인"), run: () => router.push("/login") }
          : state === "denied" || state === "gone"
            ? { label: t("기기에 남기기"), run: () => void keepOnDevice() }
            : { label: t("다시 저장"), run: () => void saveNow() };
    const stuck = isStuck(state);
    return { label: t(SAVE_LABEL[state]), stuck, help: stuck ? t(SAVE_HELP[state as SaveFailure]) : "", fix };
  }, [state, askConflict, router, keepOnDevice, saveNow]);

  // 저절로 풀리지 않는 까닭은 처음 한 번 창으로 알린다 (고칠 때마다 다시 해 보며 상태가 오가도 또 묻지 않게)
  const toldRef = useRef<SaveState>("saved");
  useEffect(() => {
    if (state === "saved") toldRef.current = "saved";
    if (state !== "signin" && state !== "denied" && state !== "gone") return;
    if (toldRef.current === state) return;
    toldRef.current = state;
    askChoice(notice.label, notice.help, [
      { text: notice.fix.label, onPress: notice.fix.run },
      { text: t("나중에"), cancel: true },
    ]);
  }, [state, notice]);

  const deviceBackups = useMemo<BackupSource<BackupEntry>>(
    () => ({
      list: () => listBackups(id),
      save: (label) => saveVersion(id, label),
      remove: (entry) => deleteVersion(id, entry),
      restore: async (entry) => {
        const saved = await restoreVersion(id, entry);
        const { localAudioUri = null, localAudioName = null } = saved;
        show(pickDoc(saved), { localAudioUri, localAudioName });
      },
    }),
    [id, show],
  );

  return {
    notice,
    /** 저장 전인 변경까지 저장한다. 다 됐으면 true */
    flush: flushSave,
    /** 화면을 떠나며 늦게 반영된 문서도 저장되게 */
    keepLatest,
    /** 팀 대형이면 그 팀 */
    teamId: cloud.teamId,
    deviceBackups: onDevice ? deviceBackups : null,
    cloudBackups: cloud.backups,
    removeDoc,
  };
}
