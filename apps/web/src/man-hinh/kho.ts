/**
 * Kho trên máy (IndexedDB): khóa thiết bị, dữ liệu đã đồng bộ, số lượt chờ gửi.
 * Màn hình tại ấp vẫn chạy khi mất mạng vì mọi nội dung đọc từ kho này.
 */
const TEN_CSDL = 'apvhs-man-hinh';
const BANG = 'kv';

function mo(): Promise<IDBDatabase> {
  return new Promise((ok, loi) => {
    const r = indexedDB.open(TEN_CSDL, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(BANG)) r.result.createObjectStore(BANG); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => loi(r.error);
  });
}
let csdl: Promise<IDBDatabase> | null = null;
const lay = () => (csdl ??= mo());

async function giaoDich<T>(kieu: IDBTransactionMode, viec: (b: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await lay();
  return new Promise((ok, loi) => {
    const gd = db.transaction(BANG, kieu);
    const r = viec(gd.objectStore(BANG));
    gd.oncomplete = () => ok(r.result);
    gd.onerror = () => loi(gd.error);
    gd.onabort = () => loi(gd.error);
  });
}

export const kho = {
  doc: <T>(khoa: string) => giaoDich<T | undefined>('readonly', (b) => b.get(khoa) as IDBRequest<T | undefined>),
  ghi: (khoa: string, giaTri: unknown) => giaoDich('readwrite', (b) => b.put(giaTri, khoa)).then(() => undefined),
  xoa: (khoa: string) => giaoDich('readwrite', (b) => b.delete(khoa)).then(() => undefined),
  xoaHet: () => giaoDich('readwrite', (b) => b.clear()).then(() => undefined),
};
