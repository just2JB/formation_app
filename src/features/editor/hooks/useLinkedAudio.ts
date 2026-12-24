import { useMemo, useState } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import { NO_AUDIO } from "@/lib/storage/localAudio";
import type { CloudAudioProps } from "../playback/CloudAudioCard";
import type { OpenedDoc } from "../types";
import { useCloudAudio } from "./useCloudAudio";
import type { Edits } from "./useEdits";

type Options = { id: string; opened: OpenedDoc; edits: Edits };

export type LinkedTrack = ReturnType<typeof useLinkedAudio>;

/** 대형에 연결한 음원. 기기 대형은 앱에 넣어 둔 파일, 클라우드 대형은 서버에 올린 것을 받아 둔 파일이다 */
export function useLinkedAudio({ id, opened, edits }: Options) {
  const { doc, commit } = edits;
  const { audioAssetId } = doc;
  const onDevice = !opened.cloud;
  const [device, setDevice] = useState(opened.audio);
  const attach = useEvent((assetId: string | null) => commit({ ...doc, audioAssetId: assetId }));
  const { uri, name, loading, failed, sending, list, refreshList, reload, upload, remove } = useCloudAudio({
    choreoId: id,
    enabled: !onDevice,
    owner: opened.cloud?.owner ?? null,
    assetId: audioAssetId ?? null,
    onAttach: attach,
  });
  const link = useEvent((picked: { uri: string; name: string }) => {
    if (onDevice) setDevice({ localAudioUri: picked.uri, localAudioName: picked.name });
    else void upload(picked);
  });
  const unlink = useEvent(() => {
    if (onDevice) setDevice(NO_AUDIO);
    else attach(null);
  });
  /** 올려 둔 음원에서 고르기 (기기 대형이면 null) */
  const shelf = useMemo<CloudAudioProps | null>(
    () =>
      onDevice
        ? null
        : { list, current: audioAssetId, onOpen: refreshList, onSelect: attach, onRemove: remove, onRetry: reload },
    [onDevice, list, audioAssetId, refreshList, attach, remove, reload],
  );

  return {
    /** 재생할 파일 */
    uri: onDevice ? device.localAudioUri : uri,
    name: onDevice ? device.localAudioName : name,
    /** 붙은 음원을 받는 중 · 못 받음 · 올리는 중이면 0~1 */
    loading,
    failed,
    sending,
    link,
    unlink,
    shelf,
    /** 기기 대형과 함께 저장하는 것 */
    device,
    setDevice,
  };
}
