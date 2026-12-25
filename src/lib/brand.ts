import Constants from "expo-constants";

/** 앱 이름. 바꿀 때는 app.json 의 name 만 고친다 */
export const APP_NAME = Constants.expoConfig?.name ?? "여기?";

/** 표시: 물음표 = 점선 동선 + 아래 댄서 점 (웹 formationBrand.js 와 같은 그림, 36 × 36) */
export const MARK_PATH =
  "M12.2 13 C12.2 9.4 15 7.4 18.2 7.4 C21.6 7.4 24.2 9.6 24.2 12.6 C24.2 15.6 21.6 16.6 19.6 18 C18.4 18.9 18 19.8 18 22";
export const MARK_HERE = { x: 18, y: 28 };
