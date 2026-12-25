import Ionicons from "@expo/vector-icons/Ionicons";
import { Image, StyleSheet } from "react-native";
import type { PlayerItem } from "@/lib/storage/playerShelf";
import { colors } from "@/lib/theme";
import { WaveBars } from "./WaveBars";

export const MEDIA_ASPECT = 16 / 9;

/** 영상의 장면이나 음원의 파형. 아직 못 뽑았으면 무엇인지 알리는 그림 */
export function MediaArt({ item, width, height }: { item: PlayerItem; width: number; height: number }) {
  const { thumbUri, video, wave } = item;
  if (thumbUri) return <Image source={{ uri: thumbUri }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} />;
  if (wave) return <WaveBars wave={wave} width={width - Math.min(28, width * 0.2)} height={height * 0.5} color={colors.textSub} />;
  return <Ionicons name={video ? "film-outline" : "musical-notes-outline"} size={Math.min(28, height * 0.44)} color={colors.textMuted} />;
}
