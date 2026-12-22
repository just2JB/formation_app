import { Directory, File, Paths } from "expo-file-system";

const DIR = "yeogi-backups";

function backupFile(id: string): File {
  return new File(new Directory(Paths.document, DIR), `${id}.json`);
}

/**
 * 백업 한 벌의 내용. 기기 저장소(AsyncStorage)는 안드로이드에서 통째로 6MB 까지라
 * 수십 벌이 쌓이는 백업은 파일로 하나씩 둔다.
 */
export async function writeBackupFile(id: string, text: string): Promise<void> {
  const file = backupFile(id);
  file.parentDirectory.create({ intermediates: true, idempotent: true });
  file.create({ overwrite: true });
  await file.write(text);
}

export async function readBackupFile(id: string): Promise<string | null> {
  const file = backupFile(id);
  return file.exists ? file.text() : null;
}

export async function dropBackupFile(id: string): Promise<void> {
  const file = backupFile(id);
  if (file.exists) file.delete();
}
