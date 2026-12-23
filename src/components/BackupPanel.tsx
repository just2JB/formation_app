import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { errorMessage } from "@/api/client";
import { confirmAsk, tell } from "@/lib/dialogs";
import { colors } from "@/lib/theme";
import { BACKUP_LABEL_MAX, formatWhen } from "@/model/backups";

export type BackupItem = {
  id: string;
  kind: "auto" | "manual";
  label: string;
  createdAt: number;
  dancerCount: number;
  formationCount: number;
  /** 남긴 사람 (여럿이 쓰는 클라우드 대형) */
  by?: string;
};

/** 백업을 두는 곳: 기기(localChoreo) 또는 클라우드(useCloudDoc) */
export type BackupSource<T extends BackupItem = BackupItem> = {
  list: () => Promise<T[]>;
  /** 지금 저장된 모습을 이름 붙여 남긴다 */
  save: (label: string) => Promise<void>;
  remove: (item: T) => Promise<void>;
  /** 그때로 되돌리고 화면까지 바꾼다 */
  restore: (item: T) => Promise<void>;
};

type Props<T extends BackupItem> = {
  source: BackupSource<T>;
  /** 아직 저장하지 않은 변경까지 저장한다. 다 됐으면 true */
  flushSave: () => Promise<boolean>;
};

/**
 * 웹 BackupPanel.jsx 이식: 지금 버전 저장(이름 붙여 보관) · 자동 백업(10분마다, 최근 10개) · 되돌리기.
 * 되돌리기 전에 지금 모습도 자동 백업으로 남으니 되돌린 것도 다시 되돌릴 수 있다.
 */
export function BackupPanel<T extends BackupItem>({ source, flushSave }: Props<T>) {
  const { width } = useWindowDimensions();
  const [backups, setBackups] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const reload = useCallback(async () => {
    try {
      const list = await source.list();
      if (!alive.current) return;
      setBackups(list);
      setError(null);
    } catch (err) {
      if (alive.current) setError(errorMessage(err, "백업 목록을 불러오지 못했어요."));
    }
  }, [source]);
  useEffect(() => {
    void reload();
  }, [reload]);

  /** 저장을 마친 뒤에 할 일. 하는 동안 버튼을 잠근다 */
  const run = async (job: () => Promise<void>, failText: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await job();
    } catch (err) {
      tell(errorMessage(err, failText));
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  // 아직 저장하지 않은 변경이 있으면 먼저 저장해야 지금 모습이 남는다
  const flushed = async () => {
    if (await flushSave()) return true;
    tell("먼저 저장을 마친 뒤에 다시 시도해 주세요.");
    return false;
  };

  const save = () =>
    run(async () => {
      if (!(await flushed())) return;
      await source.save(label);
      setLabel("");
      await reload();
    }, "버전을 저장하지 못했어요.");

  const restore = (b: T) =>
    confirmAsk(
      `'${b.label || formatWhen(b.createdAt)}' 시점으로 되돌릴까요?`,
      "지금 모습은 자동 백업에 남아서 다시 돌아올 수 있어요.",
      "되돌리기",
      () =>
        void run(async () => {
          if (!(await flushed())) return;
          await source.restore(b);
          await reload();
        }, "되돌리지 못했어요."),
    );

  const remove = (b: T) =>
    confirmAsk(`'${b.label || formatWhen(b.createdAt)}' 버전을 지울까요?`, "", "지우기", () =>
      void run(async () => {
        await source.remove(b);
        await reload();
      }, "지우지 못했어요."),
    );

  const manual = (backups ?? []).filter((b) => b.kind === "manual");
  const auto = (backups ?? []).filter((b) => b.kind === "auto");
  const small = width <= 380;

  const row = (b: T) => (
    <View key={b.id} style={[styles.row, small && { gap: 8 }]}>
      {small ? null : (
        <View style={styles.icon}>
          <Ionicons name={b.kind === "manual" ? "bookmark-outline" : "time-outline"} size={15} color={colors.text} />
        </View>
      )}
      <View style={styles.text}>
        <Text style={styles.strong} numberOfLines={1}>
          {b.label || formatWhen(b.createdAt)}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {b.label ? `${formatWhen(b.createdAt)} · ` : ""}대형 {b.formationCount} · 인원 {b.dancerCount}
          {b.by ? ` · ${b.by}` : ""}
        </Text>
      </View>
      <View style={styles.actions}>
        <Pressable
          style={({ pressed }) => [styles.restore, pressed && styles.restorePressed, busy && styles.off]}
          disabled={busy}
          onPress={() => restore(b)}
          accessibilityRole="button"
          accessibilityLabel={`${b.label || formatWhen(b.createdAt)} 시점으로 되돌리기`}
        >
          <Ionicons name="arrow-undo-outline" size={13} color={colors.text} />
          <Text style={styles.restoreText}>되돌리기</Text>
        </Pressable>
        {b.kind === "manual" ? (
          <Pressable
            style={[styles.remove, busy && styles.off]}
            disabled={busy}
            onPress={() => remove(b)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel="이 버전 지우기"
          >
            {({ pressed }) => <Ionicons name="trash-outline" size={16} color={pressed ? colors.danger : colors.textMuted} />}
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={styles.panel}>
      <View style={styles.card}>
        <Text style={styles.title}>지금 버전 저장</Text>
        <Text style={styles.hint}>이름을 붙여 두면 지울 때까지 보관돼요.</Text>
        <View style={styles.saveRow}>
          <TextInput
            style={[styles.input, focused && styles.inputOn]}
            value={label}
            onChangeText={setLabel}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            maxLength={BACKUP_LABEL_MAX}
            placeholder="예: 1절 완성, 공연 전 최종"
            placeholderTextColor={colors.textMuted}
            returnKeyType="done"
            onSubmitEditing={() => void save()}
            accessibilityLabel="버전 이름"
          />
          <Pressable
            style={[styles.saveBtn, busy && styles.off]}
            disabled={busy}
            onPress={() => void save()}
            accessibilityRole="button"
          >
            <Text style={styles.saveText}>저장</Text>
          </Pressable>
        </View>
      </View>

      {error ? <Text style={styles.hint}>{error}</Text> : null}
      {backups == null && !error ? <Text style={styles.hint}>불러오는 중…</Text> : null}

      {backups ? (
        <>
          <View style={styles.group}>
            <Text style={styles.groupTitle}>저장한 버전 {manual.length > 0 ? manual.length : ""}</Text>
            {manual.length === 0 ? (
              <Text style={styles.hint}>아직 저장한 버전이 없어요.</Text>
            ) : (
              <View style={styles.list}>{manual.map(row)}</View>
            )}
          </View>
          <View style={styles.group}>
            <Text style={styles.groupTitle}>자동 백업</Text>
            <Text style={styles.hint}>편집하면 10분에 한 번 바뀌기 전 모습을 남겨요. 최근 10개까지.</Text>
            {auto.length === 0 ? (
              <Text style={styles.hint}>아직 자동 백업이 없어요.</Text>
            ) : (
              <View style={styles.list}>{auto.map(row)}</View>
            )}
          </View>
        </>
      ) : null}
    </View>
  );
}

const ink = (a: number) => `rgba(236,236,238,${a})`;

// 17-backup.css + 11-edit-polish.css (.fmSheet__body .fmPanel)
const styles = StyleSheet.create({
  panel: { gap: 14, padding: 14, borderRadius: 16, backgroundColor: ink(0.04) },
  card: { gap: 8, padding: 14, borderRadius: 16, backgroundColor: ink(0.05) },
  title: { color: colors.text, fontSize: 14, fontWeight: "700" },
  hint: { color: colors.textSub, fontSize: 12, lineHeight: 17 },
  saveRow: { flexDirection: "row", gap: 6 },
  input: {
    flex: 1,
    minWidth: 0,
    height: 38,
    paddingVertical: 0,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ink(0.1),
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 14,
  },
  inputOn: { borderColor: ink(0.4) },
  saveBtn: {
    height: 38,
    paddingHorizontal: 18,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.text,
  },
  saveText: { color: colors.bg, fontSize: 14, fontWeight: "700" },
  off: { opacity: 0.4 },
  group: { gap: 6 },
  groupTitle: { color: colors.text, fontSize: 13, fontWeight: "700", marginHorizontal: 2 },
  list: { gap: 6, marginTop: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingRight: 10,
    paddingLeft: 12,
    borderRadius: 14,
    backgroundColor: ink(0.04),
  },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: ink(0.08),
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  strong: { color: colors.text, fontSize: 13, fontWeight: "700" },
  sub: { color: colors.textSub, fontSize: 11 },
  actions: { flexDirection: "row", alignItems: "center", gap: 4 },
  restore: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: ink(0.08),
  },
  restorePressed: { backgroundColor: ink(0.2) },
  restoreText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  remove: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
