import { encode, END, type Plan } from "./model";
import { parseReplay } from "./scenarios";

type Save = { link: string; time: number };
let connection: Promise<IDBDatabase> | undefined;
function database() {
  return (connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("butterfly-effect", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("plays");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}
export async function save(plan: Plan, time: number) {
  const db = await database();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("plays", "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.objectStore("plays").put({ link: encode(plan), time }, "last");
  });
}
export async function load() {
  const db = await database();
  const value = await new Promise<Save | undefined>((resolve, reject) => {
    const request = db.transaction("plays").objectStore("plays").get("last");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  if (!value || typeof value.link !== "string" || !Number.isInteger(value.time) || value.time < 0 || value.time > END)
    return null;
  const plan = parseReplay(value.link);
  return plan ? { plan, time: value.time } : null;
}
