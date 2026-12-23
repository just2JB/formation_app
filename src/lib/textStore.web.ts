import AsyncStorage from "@react-native-async-storage/async-storage";
import type { TextStore } from "./textStore";

/** 웹 빌드: 하나씩 브라우저 저장소에 둔다 */
export function createTextStore({ webKey }: { folder: string[]; webKey: string }): TextStore {
  const key = (id: string) => `${webKey}${id}`;
  return {
    write: (id, text) => AsyncStorage.setItem(key(id), text),
    read: (id) => AsyncStorage.getItem(key(id)),
    drop: (id) => AsyncStorage.removeItem(key(id)),
    async clear() {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(webKey));
      if (keys.length > 0) await AsyncStorage.multiRemove(keys);
    },
  };
}
