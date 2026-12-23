import AsyncStorage from "@react-native-async-storage/async-storage";

const key = (id: string) => `yeogi.local.backup.v1.${id}`;

/** 웹 빌드: 백업 한 벌의 내용을 브라우저 저장소에 하나씩 둔다 */
export async function writeBackupFile(id: string, text: string): Promise<void> {
  await AsyncStorage.setItem(key(id), text);
}

export async function readBackupFile(id: string): Promise<string | null> {
  return AsyncStorage.getItem(key(id));
}

export async function dropBackupFile(id: string): Promise<void> {
  await AsyncStorage.removeItem(key(id));
}
