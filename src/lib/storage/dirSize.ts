import type { Directory } from "expo-file-system";
import { Platform } from "react-native";

/** 폴더에 든 파일을 모두 더한 크기 (바이트). 없거나 읽을 수 없으면 0 */
export function dirSize(dir: Directory): number {
  if (Platform.OS === "web") return 0;
  try {
    return dir.exists ? (dir.size ?? 0) : 0;
  } catch {
    return 0;
  }
}
