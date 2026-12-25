/** 편집기 코드를 미리 읽어 둔다: 처음 여는 대형도 기다리지 않게 */
export const warmEditor = () => {
  // import() 로 부르면 개발 서버에서는 파일을 따로 받아 온다
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("./EditorScreen");
};
