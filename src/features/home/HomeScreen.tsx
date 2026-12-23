import { useCallback } from "react";
import { StyleSheet, View } from "react-native";
import type { HomeTab } from "@/components/HomeHeader";
import { colors } from "@/lib/theme";
import { SETTINGS, useSavedFlag } from "@/lib/useSavedSetting";
import { CloudHome } from "./CloudHome";
import { DeviceHome } from "./DeviceHome";

/** 홈: 기기에 저장한 대형과 클라우드에 올린 대형. 마지막에 본 쪽을 기억한다 */
export function HomeScreen() {
  const [cloud, setCloud] = useSavedFlag(SETTINGS.homeCloud);
  const onTab = useCallback((next: HomeTab) => setCloud(next === "cloud"), [setCloud]);
  return (
    <View style={styles.screen}>
      {cloud ? <CloudHome tab="cloud" onTab={onTab} /> : <DeviceHome tab="device" onTab={onTab} />}
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.bg } });
