import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { Platform, StyleSheet } from "react-native";
import { FormationGlyph } from "@/components/FormationGlyph";
import { TabBar } from "@/components/TabBar";
import { useRail } from "@/lib/hooks/usePageLayout";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";

const ICON = 24;
const tint = (focused: boolean) => (focused ? colors.text : colors.textSub);
const tabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

/** 앱의 큰 갈래. 폰은 아래에, 태블릿과 폰 가로는 왼쪽에 세운다 */
export default function TabsLayout() {
  const rail = useRail();
  return (
    <Tabs
      tabBar={tabBar}
      // 안드로이드에서는 떼어 두면, 위로 다른 화면이 열리는 순간 탭의 내용이 먼저 사라져 까맣게 비친다
      detachInactiveScreens={Platform.OS !== "android"}
      screenOptions={{ headerShown: false, sceneStyle: styles.scene, tabBarPosition: rail ? "left" : "bottom" }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("대형#탭"),
          tabBarIcon: ({ focused }) => <FormationGlyph size={ICON} color={tint(focused)} />,
        }}
      />
      <Tabs.Screen
        name="player"
        options={{
          title: t("플레이어"),
          tabBarIcon: ({ focused }) => <Ionicons name={focused ? "play-circle" : "play-circle-outline"} size={ICON + 2} color={tint(focused)} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t("설정"),
          tabBarIcon: ({ focused }) => <Ionicons name={focused ? "settings" : "settings-outline"} size={ICON} color={tint(focused)} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({ scene: { backgroundColor: colors.bg } });
