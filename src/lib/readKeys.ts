import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * 기기 저장소에서 여러 개를 읽는다 (없는 것은 null).
 * AsyncStorage.multiGet 은 하던 일을 마친 뒤에야 읽기 시작해서, 앱을 켜는 동안에는 그만큼 늦어진다.
 */
export const readKeys = (keys: string[]): Promise<(string | null)[]> => Promise.all(keys.map((key) => AsyncStorage.getItem(key)));
