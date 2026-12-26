import Constants from "expo-constants";

/** 앱 이름. 바꿀 때는 app.json 의 name 만 고친다 */
export const APP_NAME = Constants.expoConfig?.name ?? "FormPlay";

/** 표시: 여섯 사람이 세 줄(3 · 2 · 1)로 서서 재생 표시(▶)가 된 대형. 앱 아이콘 · 웹 formationBrand.js 와 같은 그림 (36 × 36) */
export const MARK_DOTS = [
  [12.1, 9],
  [12.1, 18],
  [12.1, 27],
  [19.9, 13.5],
  [19.9, 22.5],
  [27.7, 18],
] as const;
export const MARK_R = 3.8;
