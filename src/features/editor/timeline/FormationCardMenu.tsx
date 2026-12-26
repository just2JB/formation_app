import { useRef, useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { PopMenu, type PopMenuItem } from "@/components/PopMenu";
import { useEvent } from "@/lib/hooks/useEvent";
import { colors } from "@/lib/theme";
import { NAME_MAX } from "@/model/formationModel";
import { t } from "@/model/i18n";

type Props = {
  x: number;
  y: number;
  index: number;
  count: number;
  name: string;
  full: boolean;
  holdMs: number;
  /** 고치던 이름을 넣고 할 일까지 한 번에 반영한다. 이름이 그대로면 name 은 null */
  onDone: (action: CardAction | null, name: string | null) => void;
  onClose: () => void;
};
export type CardAction = "copy" | "hold" | "prev" | "next" | "delete";

/** 웹 FormationTimeline.jsx 카드 메뉴 이식: 이름 칸 · 바로 뒤에 복사 · 지우기 (+ 길이 · 옮기기: 웹은 끌어서만) */
export function FormationCardMenu({ x, y, index, count, name, full, holdMs, onDone, onClose }: Props) {
  const [draft, setDraft] = useState(name);
  const sentRef = useRef(false);
  const done = useEvent((action: CardAction | null) => {
    if (sentRef.current) return;
    sentRef.current = true;
    const next = draft.trim();
    onDone(action, next === name ? null : next);
  });
  const item = (key: CardAction, icon: PopMenuItem["icon"], label: string, extra?: Partial<PopMenuItem>): PopMenuItem => ({
    key,
    icon,
    label,
    onPress: () => done(key),
    ...extra,
  });

  return (
    <PopMenu
      x={x}
      y={y}
      label={t("대형 메뉴")}
      onClose={() => {
        done(null);
        onClose();
      }}
      items={[
        item("copy", "copy-outline", t("바로 뒤에 복사"), { disabled: full }),
        item("hold", "timer-outline", t("길이 {n}초", { n: (holdMs / 1000).toFixed(1) })),
        ...(index > 0 ? [item("prev", "arrow-back-outline", t("앞으로 옮기기"))] : []),
        ...(index < count - 1 ? [item("next", "arrow-forward-outline", t("뒤로 옮기기"))] : []),
        item("delete", "trash-outline", t("지우기"), { danger: true, disabled: count <= 1 }),
      ]}
    >
      <TextInput
        style={styles.name}
        value={draft}
        onChangeText={setDraft}
        placeholder={t("대형 {n}", { n: index + 1 })}
        placeholderTextColor={colors.textMuted}
        maxLength={NAME_MAX}
        returnKeyType="done"
        accessibilityLabel={t("대형 이름")}
        onSubmitEditing={() => {
          done(null);
          onClose();
        }}
      />
    </PopMenu>
  );
}

// 11-edit-polish.css .fmMenu__name
const styles = StyleSheet.create({
  name: {
    marginTop: 2,
    marginBottom: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "rgba(236,236,238,0.07)",
    color: colors.text,
    fontSize: 14,
  },
});
