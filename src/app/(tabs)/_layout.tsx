import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import { StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FormationGlyph } from "@/components/FormationGlyph";
import { BAR_H, RAIL_W, useRail } from "@/lib/hooks/usePageLayout";
import { colors } from "@/lib/theme";

const ICON = 24;
/** 그림 글꼴의 글자까지 읽지 않게 이름을 따로 준다 */
const named = (title: string) => ({ title, tabBarAccessibilityLabel: title });
const tint = (focused: boolean) => (focused ? colors.text : colors.textSub);

/** 앱의 큰 갈래. 폰은 아래에, 태블릿과 폰 가로는 왼쪽에 세운다 */
export default function TabsLayout() {
  const rail = useRail();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: styles.scene,
        tabBarPosition: rail ? "left" : "bottom",
        tabBarVariant: rail ? "material" : "uikit",
        tabBarLabelPosition: "below-icon",
        // 옆에 세우면 기본 여백이 넓어 '플레이어'가 잘린다
        tabBarStyle: [styles.bar, rail ? { width: RAIL_W + insets.left, paddingStart: insets.left, paddingEnd: 0 } : { height: BAR_H + insets.bottom }],
        tabBarLabelStyle: styles.label,
        tabBarActiveTintColor: tint(true),
        tabBarInactiveTintColor: tint(false),
        tabBarActiveBackgroundColor: "transparent",
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          ...named("대형"),
          tabBarIcon: ({ focused }) => <FormationGlyph size={ICON} color={tint(focused)} />,
        }}
      />
      <Tabs.Screen
        name="player"
        options={{
          ...named("플레이어"),
          tabBarIcon: ({ focused }) => <Ionicons name={focused ? "play-circle" : "play-circle-outline"} size={ICON + 2} color={tint(focused)} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          ...named("설정"),
          tabBarIcon: ({ focused }) => <Ionicons name={focused ? "settings" : "settings-outline"} size={ICON} color={tint(focused)} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  scene: { backgroundColor: colors.bg },
  bar: { backgroundColor: colors.bg, borderColor: colors.borderSub },
  label: { fontSize: 11, lineHeight: 15, fontWeight: "600" },
});
