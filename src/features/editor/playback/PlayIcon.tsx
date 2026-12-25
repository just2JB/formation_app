import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { ActivityIndicator } from "react-native";
import { colors } from "@/lib/theme";

/** 재생 버튼 안 그림: 재생 · 멈춤 · 준비 중(웹 .fmPlay--waiting) */
export const PlayIcon = memo(function PlayIcon({ on, waiting, size }: { on: boolean; waiting: boolean; size: number }) {
  if (waiting) return <ActivityIndicator size={size} color={colors.bg} />;
  return <Ionicons name={on ? "pause" : "play"} size={size} color={colors.bg} />;
});
