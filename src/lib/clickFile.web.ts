/** 웹 빌드: 박 소리 음원을 메모리 주소로 넘긴다 */
export async function saveClickFile(wav: Uint8Array): Promise<string> {
  return URL.createObjectURL(new Blob([wav as Uint8Array<ArrayBuffer>], { type: "audio/wav" }));
}

export function dropClickFile(uri: string) {
  URL.revokeObjectURL(uri);
}
