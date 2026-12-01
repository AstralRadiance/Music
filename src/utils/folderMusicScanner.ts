// Utilities for scanning folders and multi-file selections of music files

const AUDIO_EXT_REGEX = /\.(mp3|wav|ogg|flac|m4a|aac|opus|webm|aiff|alac)$/i;
const IMAGE_EXT_REGEX = /\.(jpg|jpeg|png|webp|gif|avif)$/i;
const PREFERRED_COVER_NAME_REGEX = /^(cover|folder|album|front|artwork|thumb)/i;

export interface ScannedMusicBatch {
  audioFiles: File[];
  detectedCoverFile: File | null;
  detectedFolderName: string | null;
}

export function isSupportedAudioFile(file: File): boolean {
  if (file.name.startsWith('.')) return false;
  return file.type.startsWith('audio/') || AUDIO_EXT_REGEX.test(file.name);
}

function isImageFile(file: File): boolean {
  if (file.name.startsWith('.')) return false;
  return file.type.startsWith('image/') || IMAGE_EXT_REGEX.test(file.name);
}

function getRelativePath(file: File, customPath?: string): string {
  if (customPath) return customPath;
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  return rel && rel.length > 0 ? rel : file.name;
}

function summarizeEntries(
  items: Array<{ file: File; relativePath: string }>,
  explicitRootFolder?: string | null
): ScannedMusicBatch {
  const sorted = [...items].sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath, undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  );

  const audioFiles: File[] = [];
  const imageFiles: File[] = [];
  let inferredFolder: string | null = explicitRootFolder || null;

  for (const entry of sorted) {
    if (!inferredFolder && entry.relativePath.includes('/')) {
      const topSegment = entry.relativePath.split('/').filter(Boolean)[0];
      if (topSegment) inferredFolder = topSegment;
    }
    if (isSupportedAudioFile(entry.file)) {
      audioFiles.push(entry.file);
    } else if (isImageFile(entry.file)) {
      imageFiles.push(entry.file);
    }
  }

  let detectedCoverFile: File | null = null;
  if (imageFiles.length > 0) {
    detectedCoverFile =
      imageFiles.find((img) => PREFERRED_COVER_NAME_REGEX.test(img.name)) ||
      (imageFiles.length === 1 ? imageFiles[0] : null);
  }

  return {
    audioFiles,
    detectedCoverFile,
    detectedFolderName: inferredFolder,
  };
}

export function scanSelectedFileList(files: FileList | File[]): ScannedMusicBatch {
  const arr = Array.from(files);
  return summarizeEntries(
    arr.map((file) => ({
      file,
      relativePath: getRelativePath(file),
    }))
  );
}

// Minimal WebKit FileSystemEntry typings for cross-browser folder drag-and-drop
interface FsEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
}

interface FsFileEntry extends FsEntry {
  file: (success: (f: File) => void, error?: (err: unknown) => void) => void;
}

interface FsDirectoryReader {
  readEntries: (
    success: (entries: FsEntry[]) => void,
    error?: (err: unknown) => void
  ) => void;
}

interface FsDirectoryEntry extends FsEntry {
  createReader: () => FsDirectoryReader;
}

async function readAllDirectoryEntries(dirEntry: FsDirectoryEntry): Promise<FsEntry[]> {
  const reader = dirEntry.createReader();
  const collected: FsEntry[] = [];
  // Chromium returns at most 100 entries per readEntries() call; loop until empty
  while (true) {
    const batch = await new Promise<FsEntry[]>((resolve) => {
      reader.readEntries(
        (entries) => resolve(entries || []),
        () => resolve([])
      );
    });
    if (batch.length === 0) break;
    collected.push(...batch);
  }
  return collected;
}

async function traverseEntry(
  entry: FsEntry,
  out: Array<{ file: File; relativePath: string }>
): Promise<void> {
  if (entry.isFile) {
    const fileEntry = entry as FsFileEntry;
    const file = await new Promise<File | null>((resolve) => {
      fileEntry.file(
        (f) => resolve(f),
        () => resolve(null)
      );
    });
    if (file) {
      const cleanRel = entry.fullPath.replace(/^\/+/, '') || file.name;
      out.push({ file, relativePath: cleanRel });
    }
  } else if (entry.isDirectory) {
    const dirEntry = entry as FsDirectoryEntry;
    const children = await readAllDirectoryEntries(dirEntry);
    for (const child of children) {
      await traverseEntry(child, out);
    }
  }
}

export async function scanDroppedDataTransfer(
  dataTransfer: DataTransfer
): Promise<ScannedMusicBatch> {
  const items = dataTransfer.items ? Array.from(dataTransfer.items) : [];
  const webkitEntries: FsEntry[] = [];

  for (const item of items) {
    const getter = (item as DataTransferItem & { webkitGetAsEntry?: () => FsEntry | null })
      .webkitGetAsEntry;
    if (typeof getter === 'function') {
      const entry = getter.call(item);
      if (entry) webkitEntries.push(entry);
    }
  }

  if (webkitEntries.length > 0) {
    const collected: Array<{ file: File; relativePath: string }> = [];
    const firstDir = webkitEntries.find((e) => e.isDirectory)?.name || null;
    for (const entry of webkitEntries) {
      await traverseEntry(entry, collected);
    }
    return summarizeEntries(collected, firstDir);
  }

  return scanSelectedFileList(dataTransfer.files);
}
