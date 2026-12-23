import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, PAGE } from "@/lib/theme";
import licenses from "./licenses.json";

type Package = (typeof licenses.packages)[number];
const keyOf = (item: Package) => `${item.name}@${item.version}`;

/** 앱에 들어간 오픈소스. 목록은 scripts/licenses.mjs 가 만든다 */
export function LicensesScreen() {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <FlatList
      data={licenses.packages}
      keyExtractor={keyOf}
      extraData={open}
      contentContainerStyle={[
        styles.page,
        { paddingLeft: PAGE.pad + insets.left, paddingRight: PAGE.pad + insets.right, paddingBottom: 40 + insets.bottom },
      ]}
      renderItem={({ item }) => {
        const key = keyOf(item);
        const on = key === open;
        return (
          <View style={styles.item}>
            <Pressable
              style={({ pressed }) => [styles.head, pressed && styles.dim]}
              onPress={() => setOpen(on ? null : key)}
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${item.license}`}
              accessibilityState={{ expanded: on }}
            >
              <Text style={styles.name} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.kind}>{item.license}</Text>
            </Pressable>
            {on ? (
              <Text style={styles.text} selectable>
                {[item.version, item.owners.join("\n"), item.text == null ? "" : licenses.texts[item.text]].filter(Boolean).join("\n\n")}
              </Text>
            ) : null}
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: PAGE.narrow, alignSelf: "center" },
  item: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderSub },
  head: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  dim: { opacity: 0.6 },
  name: { flex: 1, color: colors.text, fontSize: 15 },
  kind: { color: colors.textSub, fontSize: 13 },
  text: { paddingBottom: 16, color: colors.textSub, fontSize: 13, lineHeight: 20 },
});
