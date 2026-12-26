import type { VideoPlayer, VideoSource } from "expo-video";
import { useEffect } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { VideoPicture } from "@/components/VideoPicture";
import { useEvent } from "@/lib/hooks/useEvent";
import { useVideoFile } from "@/lib/media/useVideoFile";

/** 소리를 맡을 재생기와 거기 든 파일. ok: 열렸는지 (못 열었으면 거짓) */
export type Voice = { player: VideoPlayer; source: VideoSource; ok: boolean };

type Props = {
  source: VideoSource;
  /** 파일을 열었거나 열지 못했다 */
  onOpen: (voice: Voice) => void;
};

const nothing = () => {};

/** 영상의 소리만 맡는 재생기. 화면에는 아무것도 보이지 않는다 */
export function SoundPlayer({ source, onOpen }: Props) {
  const { player, loaded } = useVideoFile(source, false, nothing);
  const open = useEvent(onOpen);
  useEffect(() => {
    const look = (status: string) => {
      if (status === "readyToPlay" || status === "error") open({ player, source: loaded, ok: status !== "error" });
    };
    look(player.status);
    const sub = player.addListener("statusChange", (e) => look(e.status));
    return () => sub.remove();
  }, [loaded, open, player]);
  // 웹 빌드는 화면에 있어야 소리가 난다
  return Platform.OS === "web" ? (
    <View style={styles.hidden}>
      <VideoPicture player={player} />
    </View>
  ) : null;
}

const styles = StyleSheet.create({
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" },
});
