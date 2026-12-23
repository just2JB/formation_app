/** 웹 빌드는 화면마다 파일이 따로다. 화면이 부르는 것과 같은 파일을 받아만 둔다 (다른 길로 부르면 파일이 하나 더 갈라진다) */
export const warmEditor = () => {
  void import("@/app/choreo/[id]").catch(() => {});
};
