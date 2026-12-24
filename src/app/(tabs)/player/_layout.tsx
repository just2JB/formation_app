import { Stack } from "expo-router";
import { colors } from "@/lib/theme";

/** 폴더 주소로 바로 열어도 뒤로 가면 플레이어의 첫 화면이 나온다 */
export const unstable_settings = { anchor: "index" };

/** 플레이어 탭: 폴더에 들어가도 탭 막대는 그대로 있다 */
export default function PlayerLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
