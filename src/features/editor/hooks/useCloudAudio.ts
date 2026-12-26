import { useCallback, useEffect, useRef, useState } from "react";
import { deleteAudio, fetchAudios, type AudioList } from "@/api/assets";
import { errorMessage } from "@/api/client";
import { cloudAudioFile, uploadCloudAudio } from "@/lib/cloud/cloudAudio";
import { attachAudio, whileEditing } from "@/lib/cloud/cloudCopy";
import { tell } from "@/lib/dialogs";
import { useLatest } from "@/lib/hooks/useLatest";
import { deleteLocalAudioFile } from "@/lib/storage/localAudio";
import { t } from "@/model/i18n";

type Picked = { uri: string; name: string };

type Options = {
  choreoId: string;
  /** 클라우드 대형일 때만 */
  enabled: boolean;
  /** 지금 대형에 붙은 음원 */
  assetId: string | null;
  /** 연 사람 */
  owner: string | null;
  /** 음원을 바꾼다 (null 이면 연결 해제) */
  onAttach: (assetId: string | null) => void;
};

/**
 * 클라우드 대형의 음원: 붙은 음원을 기기로 받아 두고 그 파일 주소를 준다.
 * 새로 고른 음원은 올리는 동안에도 바로 들을 수 있고, 다 올라가면 대형에 붙인다.
 */
export function useCloudAudio({ choreoId, enabled, owner, assetId, onAttach }: Options) {
  const [file, setFile] = useState<{ assetId: string; uri: string } | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [sending, setSending] = useState<(Picked & { ratio: number }) | null>(null);
  const [list, setList] = useState<AudioList | null>(null);
  const attachRef = useLatest(onAttach);
  /** 고르거나 영상에서 떼어 앱에 넣어 둔 파일: 화면을 떠날 때 지운다 (올린 것은 cloudAudio 가 한 벌 들고 있다) */
  const temps = useRef(new Set<string>());
  const alive = useRef(true);
  const busy = useRef(false);

  const dropTemps = useCallback(() => {
    for (const uri of temps.current) deleteLocalAudioFile(uri);
    temps.current.clear();
  }, []);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (!busy.current) dropTemps();
    };
  }, [dropTemps]);

  // 떠났다가 다시 열어도, 앞의 화면이 올리던 음원이 이 화면의 문서에 붙는다
  useEffect(
    () => (enabled ? whileEditing(choreoId, (id) => attachRef.current(id)) : undefined),
    [enabled, choreoId, attachRef],
  );

  const fileId = file?.assetId;
  const load = useCallback(async () => {
    if (!enabled || !assetId || fileId === assetId) return;
    await cloudAudioFile(assetId).then(
      (uri) => alive.current && setFile({ assetId, uri }),
      () => alive.current && setFailedId(assetId),
    );
  }, [enabled, assetId, fileId]);
  useEffect(() => {
    void load();
  }, [load]);
  const reload = useCallback(() => {
    setFailedId(null);
    return load();
  }, [load]);
  // 다른 음원을 붙였다가 되돌리면, 앞서 못 받았던 음원도 다시 받는 중으로 보인다
  const [wanted, setWanted] = useState(assetId);
  if (wanted !== assetId) {
    setWanted(assetId);
    setFailedId(null);
  }

  const refreshList = useCallback(async () => {
    if (!enabled) return;
    const next = await fetchAudios(choreoId).catch(() => null);
    if (next && alive.current) setList(next);
  }, [enabled, choreoId]);
  // 이름을 보여 주려고: 음원이 처음 보이거나 바뀌었을 때
  useEffect(() => {
    if (assetId) void refreshList();
  }, [assetId, refreshList]);

  const upload = useCallback(
    async (picked: Picked) => {
      if (busy.current) return;
      busy.current = true;
      temps.current.add(picked.uri);
      setSending({ ...picked, ratio: 0 });
      try {
        const id = await uploadCloudAudio(choreoId, picked, (ratio) => {
          if (alive.current) setSending({ ...picked, ratio });
        });
        if (alive.current) {
          // 지금 틀고 있는 파일 그대로 쓴다 (주소가 바뀌면 재생이 끊긴다)
          setFile({ assetId: id, uri: picked.uri });
          attachRef.current(id);
        } else if (owner) {
          // 안 되면 음원 목록에 남아 있어 다시 고를 수 있다
          await attachAudio(owner, choreoId, id).catch(() => {});
        }
      } catch (error) {
        if (alive.current) tell(t("음원을 올리지 못했어요"), errorMessage(error, t("잠시 뒤 다시 해 주세요.")));
      } finally {
        busy.current = false;
        if (alive.current) setSending(null);
        else dropTemps();
      }
    },
    [choreoId, owner, dropTemps, attachRef],
  );

  const remove = useCallback(
    async (id: string) => {
      try {
        await deleteAudio(id);
        if (id === assetId) attachRef.current(null);
        await refreshList();
      } catch (error) {
        tell(errorMessage(error, t("음원을 지우지 못했어요.")));
      }
    },
    [assetId, refreshList, attachRef],
  );

  const ready = assetId != null && fileId === assetId;
  const asset = list?.assets.find((a) => a._id === assetId);
  return {
    uri: sending?.uri ?? (ready ? file!.uri : null),
    name: sending?.name ?? (assetId ? asset?.title || asset?.originalName || t("연결된 음원") : null),
    /** 붙은 음원을 받는 중 */
    loading: Boolean(assetId) && !sending && !ready && failedId !== assetId,
    failed: Boolean(assetId) && !sending && !ready && failedId === assetId,
    /** 올리는 중이면 0~1 */
    sending: sending ? sending.ratio : null,
    list,
    refreshList,
    reload,
    upload,
    remove,
  };
}
