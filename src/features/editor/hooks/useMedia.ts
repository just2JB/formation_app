import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, type GestureResponderEvent } from "react-native";
import { confirmAsk, tell } from "@/lib/dialogs";
import { useEvent } from "@/lib/hooks/useEvent";
import type { MediaSource } from "@/lib/media/pickMedia";
import { deleteLocalAudioFile, pickLocalAudio, soundFromVideo } from "@/lib/storage/localAudio";
import type { StageVideo } from "@/lib/storage/localVideo";
import { t } from "@/model/i18n";
import { videoSoundOn } from "@/model/stageVideo";
import { SoundError } from "@/model/videoSound";
import { shareFile } from "../export/exportFile";
import type { Playback } from "../playback/usePlayback";
import type { useStageVideo } from "../video/useStageVideo";
import type { LinkedTrack } from "./useLinkedAudio";

/** 영상에서 음원을 떼지 못했을 때. quiet: 영상을 넣으면서 저절로 뗀 것이라, 소리가 없는 영상이면 알리지 않는다 */
function tellNoSound(error: unknown, quiet = false) {
  const reason = error instanceof SoundError ? error.reason : null;
  if (reason === "none") {
    if (!quiet) tell(t("소리가 없는 영상이에요"), t("소리가 있는 영상이나 음원 파일을 골라 주세요."));
  } else if (reason === "format") {
    tell(t("이 영상에서는 음원을 떼지 못해요"), t("mp4 · mov 영상이나 음원 파일을 골라 주세요."));
  } else {
    tell(t("영상에서 음원을 떼지 못했어요"), t("저장 공간이 넉넉한지 확인한 뒤 다시 해 주세요."));
  }
}

type Options = {
  audio: LinkedTrack;
  stageVideo: ReturnType<typeof useStageVideo>;
  play: Playback;
  canEdit: boolean;
  /** 음악과 영상 소리는 끄고 박 소리만 듣는 중 */
  clicksOnly: boolean;
  /** 영상을 고를 곳(사진 앱 · 파일)을 묻는다 */
  askSource: (x: number, y: number) => void;
};

export type Media = ReturnType<typeof useMedia>;

/** 음원과 같이 보는 영상을 넣고 빼기. 영상의 소리를 떼어 음원으로 쓰기도 한다 */
export function useMedia({ audio, stageVideo, play, canEdit, clicksOnly, askSource }: Options) {
  const { video, busy: addingVideo, pick, patch } = stageVideo;
  /** 영상에서 음원을 떼는 중 */
  const [takingSound, setTakingSound] = useState(false);
  /** 영상 맞추기 창 */
  const [syncing, setSyncing] = useState(false);
  const videoShown = Boolean(video && !video.hidden);
  if (syncing && !videoShown) setSyncing(false);
  const audioBusy = takingSound || audio.sending != null;
  const onDevice = !audio.shelf;

  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const link = useEvent((picked: { uri: string; name: string }) => {
    // 고르거나 떼는 사이에 재생을 눌렀을 수도 있다
    if (play.playing) play.pause();
    audio.link(picked);
  });
  const pickAudio = useEvent(async () => {
    if (audioBusy || !canEdit) return;
    try {
      const picked = await pickLocalAudio(() => setTakingSound(true));
      if (picked) link(picked);
    } catch (error) {
      if (error instanceof SoundError) tellNoSound(error);
      else tell(t("음원을 불러오지 못했어요"));
    } finally {
      setTakingSound(false);
    }
  });
  const removeAudio = useEvent(() => {
    if (play.playing || play.waiting) play.pause();
    audio.unlink();
  });
  const shareAudio = useEvent(async () => {
    if (!audio.uri) return;
    try {
      await shareFile(audio.uri, audio.name ?? t("음원"));
    } catch {
      tell(t("음원을 보내지 못했어요."));
    }
  });

  /** 영상 소리를 떼어 이 대형의 음원으로 연결한다: BPM 찾기 · 박자 카운트 · 파형을 다른 음원과 똑같이 쓴다 */
  const takeSound = useEvent(async (from: StageVideo, quiet?: boolean) => {
    setTakingSound(true);
    try {
      const sound = await soundFromVideo(from.uri, from.name);
      if (!aliveRef.current) {
        deleteLocalAudioFile(sound.uri);
        return;
      }
      link(sound);
      // 소리가 시작하는 장면이 음원 0초. 영상 소리는 끈다 (같은 소리가 겹치지 않게)
      patch({ offsetMs: sound.startMs, sound: null });
    } catch (error) {
      if (aliveRef.current) tellNoSound(error, quiet);
    } finally {
      if (aliveRef.current) setTakingSound(false);
    }
  });
  const askSound = useEvent((from: StageVideo | null) => {
    if (!from || audioBusy) return;
    const take = () => void takeSound(from);
    // 클라우드 대형의 음원은 서버에 올라간다: 영상 소리를 묻지 않고 올리지 않는다
    const upload = onDevice ? "" : t("떼어 낸 소리는 클라우드에 올라가고, 영상은 이 기기에만 있어요.");
    if (audio.name) {
      confirmAsk(t("음원을 바꿀까요?"), [t("지금 연결된 음원 대신 이 영상의 소리를 써요."), upload].filter(Boolean).join(" "), t("바꾸기"), take);
    } else if (upload) confirmAsk(t("영상 소리를 음원으로 쓸까요?"), upload, t("음원으로 쓰기"), take);
    else take();
  });
  const addVideo = useEvent(async (from: MediaSource) => {
    if (play.playing) play.pause();
    const added = await pick(from);
    if (!added) return;
    // 음원이 있으면 영상과 시작이 다를 수 있으니 바로 맞추게 하고, 없으면 영상 소리를 음원으로 쓴다
    if (audio.name) setSyncing(true);
    else if (onDevice) await takeSound(added, true);
    else if (canEdit) askSound(added);
  });
  const chooseVideo = useEvent((x: number, y: number) => {
    if (addingVideo || takingSound) return;
    // 웹 빌드는 파일 고르기 하나뿐이다
    if (Platform.OS === "web") void addVideo("photos");
    else askSource(x, y);
  });
  /** 영상 버튼: 없으면 고르고, 있으면 숨기거나 보인다 */
  const pressVideo = useEvent((e: GestureResponderEvent) => {
    if (addingVideo || takingSound) return;
    if (video) patch({ hidden: !video.hidden });
    else chooseVideo(e.nativeEvent.pageX, e.nativeEvent.pageY);
  });

  const hidden = Boolean(video?.hidden);
  const videoButton = useMemo(
    () => ({
      shown: videoShown,
      busy: addingVideo,
      text: addingVideo ? t("넣는 중…") : videoShown ? t("켜짐") : hidden ? t("숨김") : t("불러오기"),
      label: addingVideo ? t("영상 넣는 중") : videoShown ? t("영상 숨기기") : hidden ? t("영상 보기") : t("영상 불러오기"),
    }),
    [videoShown, addingVideo, hidden],
  );

  const failed = play.audioState === "error" || audio.failed;
  const videoHeard = video && videoShown && videoSoundOn(video, false) && !clicksOnly;
  /** 음원을 떼거나 올리거나 받는 중이면 그 상태 */
  const progress = takingSound
    ? t("음원 떼는 중…")
    : audio.sending != null
      ? t("올리는 중 {n}%", { n: Math.round(audio.sending * 100) })
      : audio.loading
        ? t("음원 받는 중…")
        : null;
  return {
    audioBusy,
    failed,
    progress,
    /** 재생 줄의 음원 버튼 글자 */
    text:
      progress ??
      (failed
        ? t("음원을 불러오지 못했어요")
        : play.waiting && play.audioState === "loading"
          ? t("불러오는 중…")
          : (audio.name ?? t("음원 · 옵션"))),
    /** PC/패드 재생 모드의 재생 줄 아래 안내 (음원이 잘 나오면 없다) */
    note: audio.loading
      ? t("음원 받는 중")
      : failed
        ? t("음원을 불러오지 못했어요")
        : audio.uri
          ? null
          : videoHeard
            ? t("영상 소리로 재생")
            : t("음원 없음"),
    pickAudio,
    removeAudio,
    shareAudio,
    askSound,
    syncing,
    setSyncing,
    videoButton,
    addVideo,
    chooseVideo,
    pressVideo,
  };
}
