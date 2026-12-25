import { useCallback, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { warmEditor } from "@/features/editor/warmEditor";
import { SETTINGS, useSavedFlag } from "@/lib/storage/useSavedSetting";
import { colors } from "@/lib/theme";
import { CloudHome } from "./CloudHome";
import { DeviceHome } from "./DeviceHome";
import type { HomeTab } from "./HomeHeader";

/** 목록이 보이고 나서 편집기를 준비하기까지 */
const WARM_MS = 800;

/** 홈: 기기에 저장한 대형과 클라우드에 올린 대형. 마지막에 본 쪽을 기억한다 */
export function HomeScreen() {
  const [cloud, setCloud] = useSavedFlag(SETTINGS.homeCloud);
  useEffect(() => {
    const timer = setTimeout(warmEditor, WARM_MS);
    return () => clearTimeout(timer);
  }, []);
  const onTab = useCallback((next: HomeTab) => setCloud(next === "cloud"), [setCloud]);
  return (
    <View style={styles.screen}>
      {cloud ? <CloudHome tab="cloud" onTab={onTab} /> : <DeviceHome tab="device" onTab={onTab} />}
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.bg } });
