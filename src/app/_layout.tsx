import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Dimensions, Platform, useWindowDimensions, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { DialogHost } from "@/components/DialogHost";
import { HelperHost } from "@/features/helper/HelperHost";
import { watchTouch } from "@/features/helper/HelperWindow";
import { AuthProvider } from "@/lib/account/AuthContext";
import { booting, isBooted } from "@/lib/boot";
import { APP_NAME } from "@/lib/brand";
import { useLang } from "@/lib/i18n";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";

void SplashScreen.preventAutoHideAsync();

/** 주소로 바로 열어도 아래에 목록이 있다: 뒤로 가면 앱이 꺼지지 않고 목록이 나온다 */
export const unstable_settings = { anchor: "(tabs)" };

/**
 * 켤 때 읽을 것을 다 읽었는지. 그때까지 시작 화면이 덮고 있어서, 첫 화면은 목록이 채워진 채로 보인다.
 * 웹 빌드는 덮어 둘 시작 화면이 없고 저장소도 바로 읽혀서 기다리지 않는다.
 */
function useBooted() {
  const [booted, setBooted] = useState(() => Platform.OS === "web" || isBooted());
  useEffect(() => {
    void booting.then(() => setBooted(true));
  }, []);
  useEffect(() => {
    if (booted) SplashScreen.hide();
  }, [booted]);
  return booted;
}

/** 폰 가로 화면인지. 상태 막대를 감추면 바뀌는 window 높이 대신 화면 전체 높이로 봐야 감췄다 보였다를 되풀이하지 않는다 */
function usePhoneLandscape() {
  useWindowDimensions(); // 돌릴 때 다시 그리기
  const { width, height } = Dimensions.get("screen");
  return width > height && height <= 500;
}

/** 대형은 기기에 저장하고, 로그인은 클라우드를 쓸 때만 한다 (AuthProvider 는 앱을 켤 때 서버를 부르지 않는다) */
export default function RootLayout() {
  const phoneLandscape = usePhoneLandscape();
  const lang = useLang();
  if (!useBooted()) return null;
  return (
    <SafeAreaProvider style={{ backgroundColor: colors.bg }}>
      {/* 안드로이드 폰 가로에선 상태 막대가 제목 줄을 덮어서 아이폰처럼 감춘다 */}
      <StatusBar style="light" hidden={phoneLandscape} />
      {/* 젤리가 안내하는 버튼을 눌렀는지 엿듣는다 */}
      <View style={{ flex: 1 }} onStartShouldSetResponderCapture={watchTouch}>
        <AuthProvider>
          {/* 말을 바꾸면 화면을 모두 새로 그린다 (열려 있던 화면은 그대로 열려 있다) */}
          <Stack
            key={lang}
            screenOptions={{
              headerStyle: { backgroundColor: colors.bg },
              headerShadowVisible: false,
              headerTintColor: colors.text,
              headerTitleStyle: { fontWeight: "700" },
              contentStyle: { backgroundColor: colors.bg },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ title: APP_NAME, headerShown: false }} />
            {/* 옆으로 밀려 들어오면 여는 동안 움직이는 점들과 겹쳐 어지럽다 */}
            <Stack.Screen name="choreo/[id]" options={{ title: "", headerBackTitle: t("목록"), animation: "fade", animationDuration: 200 }} />
            <Stack.Screen name="play/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="open" options={{ headerShown: false, animation: "fade" }} />
            <Stack.Screen name="trash" options={{ title: t("휴지통"), headerBackTitle: t("목록") }} />
            <Stack.Screen name="login" options={{ title: t("로그인"), headerBackTitle: t("뒤로") }} />
            <Stack.Screen name="licenses" options={{ title: t("오픈소스 라이선스"), headerBackTitle: t("설정") }} />
            <Stack.Screen name="auth" options={{ headerShown: false }} />
          </Stack>
        </AuthProvider>
        <HelperHost />
      </View>
      <DialogHost />
    </SafeAreaProvider>
  );
}
