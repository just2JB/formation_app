export type PngFile = { name: string; base64: string };

function toFile(name: string, data: BlobPart, type: string) {
  return new File([data], name, { type });
}

function pngFile({ name, base64 }: PngFile) {
  return toFile(name, Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), "image/png");
}

/** 폰 브라우저면 공유 창. 열었으면 (취소해도) true */
async function shareFiles(files: File[]): Promise<boolean> {
  if (!window.matchMedia?.("(pointer: coarse)").matches || !navigator.canShare?.({ files })) return false;
  try {
    await navigator.share({ files });
    return true;
  } catch (err) {
    return (err as Error)?.name === "AbortError";
  }
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 웹 빌드 (웹 saveBlobs 그대로): 폰은 공유 창 한 번에, PC 는 하나씩 내려받기 */
async function save(files: File[]) {
  if (await shareFiles(files)) return;
  for (const [i, file] of files.entries()) {
    // 브라우저가 연속 내려받기를 막지 않게 조금씩 띄운다
    if (i > 0) await new Promise((r) => setTimeout(r, 400));
    download(file);
  }
}

export async function saveImages(items: PngFile[]): Promise<string | null> {
  await save(items.map(pngFile));
  return null;
}

export async function shareImage(item: PngFile): Promise<void> {
  await save([pngFile(item)]);
}

export async function shareFile(uri: string, name: string): Promise<void> {
  const blob = await (await fetch(uri)).blob();
  await save([toFile(name, blob, blob.type)]);
}

export async function shareText(name: string, text: string): Promise<void> {
  await save([toFile(name, text, "application/json")]);
}
