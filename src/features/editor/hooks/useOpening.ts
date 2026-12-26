import { useCallback, useEffect, useState } from "react";
import { fetchChoreography } from "@/api/choreography";
import { errorMessage, statusOf } from "@/api/client";
import { useAuth } from "@/lib/account/AuthContext";
import { changeKept, peekKept, readKept, toKept, withServer, type KeptDoc } from "@/lib/cloud/cloudChoreo";
import { NO_AUDIO } from "@/lib/storage/localAudio";
import { getChoreography, peekChoreography } from "@/lib/storage/localChoreo";
import { pickDoc } from "@/model/formationModel";
import { k, t } from "@/model/i18n";
import type { ChoreoDoc, Choreography } from "@/model/types";
import type { OpenedCloud, OpenedDoc } from "../types";

export type Opening =
  | { phase: "loading" }
  | { phase: "ready"; opened: OpenedDoc }
  /** 로그인해야 볼 수 있다 */
  | { phase: "signin" }
  /** again: 다시 해 보면 열릴 수도 있다 */
  | { phase: "error"; problem: string; again: boolean };

const LOADING: Opening = { phase: "loading" };
const SIGNIN: Opening = { phase: "signin" };
const FAILED = k("대형을 불러오지 못했어요");

const ready = (opened: OpenedDoc): Opening => ({ phase: "ready", opened });

const fromDevice = (item: Choreography): OpenedDoc => ({
  doc: pickDoc(item) as ChoreoDoc,
  audio: { localAudioUri: item.localAudioUri ?? null, localAudioName: item.localAudioName ?? null },
  cloud: null,
});

const fromKept = (
  owner: string,
  { doc, version, canEdit, edited }: KeptDoc,
  { teamId = null, fresh = false }: Partial<Pick<OpenedCloud, "teamId" | "fresh">> = {},
): OpenedDoc => ({ doc, audio: NO_AUDIO, cloud: { owner, version, canEdit, edited, teamId, fresh } });

/** 기기 대형을 연다. 카드를 누르기 시작할 때 이미 읽었으면 기다리지 않는다 */
export function useDeviceOpening(id: string) {
  const [opening, setOpening] = useState<Opening>(() => {
    const item = peekChoreography(id);
    return item ? ready(fromDevice(item)) : LOADING;
  });
  const waiting = opening.phase === "loading";
  useEffect(() => {
    if (!waiting) return undefined;
    let alive = true;
    getChoreography(id).then(
      (item) => {
        if (alive) setOpening(item ? ready(fromDevice(item)) : { phase: "error", problem: t("대형을 찾지 못했어요"), again: false });
      },
      () => {
        if (alive) setOpening({ phase: "error", problem: t(FAILED), again: true });
      },
    );
    return () => {
      alive = false;
    };
  }, [id, waiting]);
  const retry = useCallback(() => setOpening(LOADING), []);
  return { opening, retry };
}

/** 기기에 남은 모습이 있으면 그것을, 없으면 서버에서 받는다 */
async function openInCloud(owner: string, id: string): Promise<OpenedDoc> {
  const kept = await readKept(owner, id).catch(() => null);
  if (kept) return fromKept(owner, kept);
  return withServer(owner, id, async () => {
    // 목록에서 미리 받던 것이 그사이 왔을 수 있다 (fetchAhead)
    const came = await readKept(owner, id).catch(() => null);
    if (came) return fromKept(owner, came);
    const { choreography, canEdit } = await fetchChoreography(id);
    const got = toKept(choreography, canEdit);
    // 다 적을 때까지 기다리지 않고 보여 준다
    void changeKept(owner, id, (now) => now ?? got);
    return fromKept(owner, got, { teamId: choreography.teamId, fresh: true });
  });
}

/** 클라우드 대형을 연다. 서버의 지금 모습과 맞추는 일은 연 뒤에 한다 (useCloudDoc) */
export function useCloudOpening(id: string) {
  const { user, ready: known } = useAuth();
  const [opening, setOpening] = useState<Opening>(() => {
    const kept = user && peekKept(user._id, id);
    return kept ? ready(fromKept(user._id, kept)) : LOADING;
  });
  // 로그인하고 돌아왔으면 다시 연다
  const [askedAs, setAskedAs] = useState(user);
  if (askedAs !== user) {
    setAskedAs(user);
    if (opening.phase === "signin") setOpening(LOADING);
  }

  const userId = user?._id;
  const waiting = opening.phase === "loading";
  useEffect(() => {
    if (!waiting || !userId) return undefined;
    let alive = true;
    openInCloud(userId, id).then(
      (opened) => {
        if (alive) setOpening(ready(opened));
      },
      (error) => {
        if (!alive) return;
        setOpening(statusOf(error) === 401 ? SIGNIN : { phase: "error", problem: errorMessage(error, t(FAILED)), again: true });
      },
    );
    return () => {
      alive = false;
    };
  }, [id, userId, waiting]);

  const retry = useCallback(() => setOpening(LOADING), []);
  /** 여는 사이 지워졌거나 볼 수 없게 됐다 */
  const lose = useCallback((problem: string) => setOpening({ phase: "error", problem, again: true }), []);
  return { opening: waiting && !userId && known ? SIGNIN : opening, retry, lose };
}
