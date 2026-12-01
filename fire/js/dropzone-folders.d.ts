type DropItem = { file: File; path: string } | { name: string; path: string; problem: string };

export const folderZone: string;
export function setupFolderPicker(zone: HTMLElement, pick: (files: FileList) => void): void;
export function filePath(file: File): string;
export function readFolderDrop(transfer: DataTransfer): Promise<DropItem[]> | null;
