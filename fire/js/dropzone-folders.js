import { once } from './core.js';

export const folderZone = '.fd-dropzone[data-fd-dropzone][data-folder]:not([data-layout="logo"])';
const disabled = (zone) => zone.getAttribute('aria-disabled') === 'true';

export function setupFolderPicker(zone, pick) {
  if (!('webkitdirectory' in HTMLInputElement.prototype)) return;
  const fileInput = zone.querySelector('input[type="file"]');
  if (!fileInput || !zone.parentNode || !once(zone, 'folder-picker')) return;
  const actions = document.createElement('div');
  actions.setAttribute('data-fd-folder-picker', '');
  actions.innerHTML = `<input type="file" webkitdirectory multiple hidden>
    <button class="fd-btn" type="button" data-variant="outline">Choose folder</button>`;
  const [input, button] = actions.children;
  zone.after(actions);
  button.addEventListener('click', () => { if (!disabled(zone) && !fileInput.disabled) input.click(); });
  input.addEventListener('change', () => {
    if (!disabled(zone) && !fileInput.disabled) pick(input.files);
    input.value = '';
  });
}

export const filePath = (file) => file.webkitRelativePath || file.name;

async function readEntry(entry) {
  const path = entry.fullPath.replace(/^\//, '');
  const files = [];
  try {
    if (entry.isFile) {
      const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
      return [{ file, path }];
    }
    const reader = entry.createReader();
    // A reader can return entries in multiple batches and signals the end with an empty batch.
    for (;;) {
      const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
      if (!batch.length) return files;
      for (const child of batch) {
        for (const file of await readEntry(child)) files.push(file);
      }
    }
  } catch {
    files.push({ name: entry.name, path, problem: 'Could not read this item' });
    return files;
  }
}

export function readFolderDrop(transfer) {
  // Capture all entries and ordinary files while the drop event still grants access.
  const items = [...transfer.items].filter((item) => item.kind === 'file')
    .map((item) => ({ entry: item.webkitGetAsEntry?.(), file: item.getAsFile() }));
  if (!items.some(({ entry }) => entry?.isDirectory)) return null;
  return Promise.all(items.map(({ entry, file }) => {
    if (entry?.isDirectory) return readEntry(entry);
    return file ? [{ file, path: filePath(file) }] : [];
  })).then((groups) => groups.flat());
}
