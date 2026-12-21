/** Paper PDFs live in IndexedDB; localStorage cannot hold them. */
const DB = "margin";
const STORE = "files";

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    if (!globalThis.indexedDB) return no(new Error("This browser cannot store files. Try a normal (not private) window."));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(new Error("The file store could not be opened."));
  });
}

async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const tx = db.transaction(STORE, mode);
      const req = op(tx.objectStore(STORE));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () =>
        no(new Error(tx.error?.name === "QuotaExceededError" ? "There isn't enough space in this browser for that file." : "The file could not be saved or read."));
    });
  } finally {
    db.close();
  }
}

// PDFs are stored as raw bytes plus type, which behaves the same in every browser.
type Stored = { type: string; data: ArrayBuffer };

export async function putBlob(id: string, blob: Blob) {
  const value: Stored = { type: blob.type, data: await blob.arrayBuffer() };
  await run("readwrite", (s) => s.put(value, id));
}
export async function getBlob(id: string): Promise<Blob | null> {
  const v = (await run("readonly", (s) => s.get(id))) as Stored | undefined;
  return v ? new Blob([v.data], { type: v.type }) : null;
}
export const deleteBlob = async (id: string) => void (await run("readwrite", (s) => s.delete(id)));
export const clearBlobs = async () => void (await run("readwrite", (s) => s.clear()));
