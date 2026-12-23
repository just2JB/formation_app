import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Dimensions, useWindowDimensions } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { colors } from "@/lib/theme";

/** 폰 가로 화면인지. 상태 막대를 감추면 바뀌는 window 높이 대신 화면 전체 높이로 봐야 감췄다 보였다를 되풀이하지 않는다 */
function usePhoneLandscape() {
  useWindowDimensions(); // 돌릴 때 다시 그리기
  const { width, height } = Dimensions.get("screen");
  return width > height && height <= 500;
}

/**
 * 지금은 로그인 없이 기기에 저장해서 쓴다.
 * 로그인 · 서버 저장은 나중에: src/features/, src/lib/AuthContext.tsx, src/api/ 에 만들어 둠
 */
export default function RootLayout() {
  const phoneLandscape = usePhoneLandscape();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        {/* 안드로이드 폰 가로에선 상태 막대가 제목 줄을 덮어서 아이폰처럼 감춘다 */}
        <StatusBar style="light" hidden={phoneLandscape} />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerShadowVisible: false,
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: "700" },
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="index" options={{ title: "여기?" }} />
          <Stack.Screen name="choreo/[id]" options={{ title: "", headerBackTitle: "목록" }} />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
