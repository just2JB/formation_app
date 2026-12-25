import { useVideoPlayer, type VideoPlayer, type VideoSource } from "expo-video";
import { useEffect } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { VideoPicture } from "@/components/VideoPicture";
import { useEvent } from "@/lib/hooks/useEvent";

type Props = {
  source: VideoSource;
  /** 틀 준비가 됐다 (열지 못했으면 null) */
  onOpen: (player: VideoPlayer | null) => void;
};

const nothing = () => {};

/** 영상의 소리만 맡는 재생기. 화면에는 아무것도 보이지 않는다 */
export function SoundPlayer({ source, onOpen }: Props) {
  const player = useVideoPlayer(source, nothing);
  const open = useEvent(onOpen);
  useEffect(() => {
    const look = (status: string) => {
      if (status === "readyToPlay") open(player);
      else if (status === "error") open(null);
    };
    look(player.status);
    const sub = player.addListener("statusChange", (e) => look(e.status));
    return () => sub.remove();
  }, [open, player]);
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
