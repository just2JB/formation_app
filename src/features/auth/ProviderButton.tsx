import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { Provider } from "@/api/auth";
import { Jelly } from "@/components/Jelly";
import { radius } from "@/lib/theme";
import { k, t } from "@/model/i18n";

/** 색 · 문구 · 그림은 세 회사의 로그인 버튼 안내를 따른다 (구글 · Apple: 밝은 버튼, 카카오: #FEE500) */
const LOOK = {
  kakao: { name: k("카카오"), label: k("카카오 로그인"), back: "#FEE500", edge: "#FEE500", text: "rgba(0,0,0,0.85)" },
  google: { name: k("구글"), label: k("Google 계정으로 로그인"), back: "#FFFFFF", edge: "#747775", text: "#1F1F1F" },
  apple: { name: k("Apple"), label: k("Apple로 로그인"), back: "#FFFFFF", edge: "#FFFFFF", text: "#000000" },
} satisfies Record<Provider, object>;

const KAKAO =
  "M12 3C6.48 3 2 6.46 2 10.74c0 2.76 1.87 5.18 4.68 6.55l-.95 3.5a.3.3 0 0 0 .46.32l4.19-2.77c.53.05 1.07.08 1.62.08 5.52 0 10-3.46 10-7.73S17.52 3 12 3z";
const APPLE =
  "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701";
const GOOGLE = [
  ["#EA4335", "M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"],
  ["#4285F4", "M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"],
  ["#FBBC05", "M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"],
  ["#34A853", "M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"],
] as const;

export const providerName = (provider: Provider) => t(LOOK[provider].name);

function Mark({ provider, size }: { provider: Provider; size: number }) {
  if (provider === "google") {
    return (
      <Svg width={size} height={size} viewBox="0 0 48 48">
        {GOOGLE.map(([color, d]) => (
          <Path key={color} d={d} fill={color} />
        ))}
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={provider === "kakao" ? KAKAO : APPLE} fill="#000" />
    </Svg>
  );
}

/** 회사 색 바탕의 작은 그림. 그림이 검은색이라 어두운 화면에 바로 두면 보이지 않는다 */
export const ProviderTile = ({ provider }: { provider: Provider }) => (
  <View style={[styles.tile, { backgroundColor: LOOK[provider].back }]}>
    <Mark provider={provider} size={18} />
  </View>
);

type Props = { provider: Provider; busy: boolean; disabled: boolean; onPress: () => void };

export function ProviderButton({ provider, busy, disabled, onPress }: Props) {
  const look = LOOK[provider];
  const label = t(look.label);
  return (
    <Jelly
      feel="wide"
      style={[styles.button, { backgroundColor: look.back, borderColor: look.edge }]}
      onPress={onPress}
      disabled={disabled}
      dim={disabled && !busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled }}
    >
      {busy ? (
        <ActivityIndicator color="#1F1F1F" />
      ) : (
        <>
          <Mark provider={provider} size={20} />
          <Text style={[styles.label, { color: look.text }]}>{label}</Text>
        </>
      )}
    </Jelly>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 50, borderRadius: radius.md, borderWidth: 1 },
  label: { fontSize: 15, fontWeight: "600" },
  tile: { width: 32, height: 32, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
});
