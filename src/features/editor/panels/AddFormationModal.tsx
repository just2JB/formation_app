import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { HelperWindow } from "@/features/helper/HelperWindow";
import { useSpot } from "@/features/helper/spots";
import { MODAL_PROPS } from "@/lib/dialogs";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";

type Props = {
  /** 누른 + 버튼 자리 (화면 기준) */
  anchor: { left: number; top: number; width: number };
  currentLabel: string;
  onDuplicateCurrent: () => void;
  onDuplicateLast: () => void;
  onPreset: () => void;
  onClose: () => void;
};

const MENU_WIDTH = 300;

/**
 * 웹 AddFormationMenu.jsx + 11-edit-polish.css 이식:
 * 44px 동그란 아이콘 타일 3칸 (지금 대형 복제 · 마지막 대형 복제 · 프리셋).
 * 버튼 위쪽에 띄우되 화면 밖으로 나가지 않게
 */
export function AddFormationModal({
  anchor,
  currentLabel,
  onDuplicateCurrent,
  onDuplicateLast,
  onPreset,
  onClose,
}: Props) {
  const [host, setHost] = useState<{ w: number; h: number } | null>(null);
  // 안드로이드 가로 화면은 조작 막대가 옆에 온다
  const bars = useBarInsets();
  const width = host ? Math.min(MENU_WIDTH, host.w - bars.left - bars.right - 16) : MENU_WIDTH;
  const place = host
    ? {
        width,
        left: Math.min(Math.max(8 + bars.left, anchor.left + anchor.width / 2 - width / 2), host.w - width - 8 - bars.right),
        bottom: Math.max(8 + bars.bottom, host.h - anchor.top + 8),
      }
    : { opacity: 0 };
  const options: {
    key: string;
    spot?: "copy" | "preset";
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    sub: string;
    onPress: () => void;
  }[] = [
    { key: "current", spot: "copy", icon: "copy-outline", label: t("지금 대형 복제"), sub: t("{label} 뒤에", { label: currentLabel }), onPress: onDuplicateCurrent },
    // 낱말 가운데서 줄이 바뀌지 않게 (웹 word-break: keep-all)
    { key: "last", icon: "duplicate-outline", label: t("마지막 대형\n복제"), sub: t("맨 뒤에"), onPress: onDuplicateLast },
    { key: "preset", spot: "preset", icon: "shapes-outline", label: t("프리셋"), sub: t("모양 골라 보기"), onPress: onPreset },
  ];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} {...MODAL_PROPS}>
      <HelperWindow>
        <View
          style={StyleSheet.absoluteFill}
          onLayout={(e) => setHost({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("닫기")} />
          <View style={[styles.box, place]} role="menu" accessibilityLabel={t("대형 추가")}>
            <View style={styles.row}>
              {options.map((opt) => (
                <Option
                  key={opt.key}
                  spot={opt.spot ?? null}
                  onPress={() => {
                    onClose();
                    opt.onPress();
                  }}
                >
                  <View style={styles.iconCircle}>
                    <Ionicons name={opt.icon} size={20} color={colors.text} />
                  </View>
                  <Text style={styles.optTitle}>{opt.label}</Text>
                  <Text style={styles.optSub}>{opt.sub}</Text>
                </Option>
              ))}
            </View>
          </View>
        </View>
      </HelperWindow>
    </Modal>
  );
}

function Option({ spot, onPress, children }: { spot: "copy" | "preset" | null; onPress: () => void; children: ReactNode }) {
  const spotRef = useSpot(spot);
  return (
    <Pressable
      ref={spotRef}
      role="menuitem"
      style={({ pressed }) => [styles.option, pressed && { backgroundColor: "rgba(236,236,238,0.08)" }]}
      onPress={onPress}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    position: "absolute",
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 8,
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    boxShadow: "0px 18px 40px -14px rgba(0,0,0,0.6)",
  },
  row: { flexDirection: "row", gap: 6 },
  option: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 7,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(236,236,238,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  optTitle: { color: colors.text, fontSize: 12, fontWeight: "700", textAlign: "center" },
  optSub: { color: colors.textSub, fontSize: 11, textAlign: "center" },
});
