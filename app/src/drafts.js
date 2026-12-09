// Draft intisari per sesi. Disimpan di memori dan di perangkat (SecureStore), jadi tulisan
// tetap ada meski aplikasi ditutup, token kedaluwarsa, atau HP dimulai ulang.
// Logout menghapus semua draft (privasi di perangkat bersama).
import * as SecureStore from 'expo-secure-store';

const INDEX_KEY = 'pahamin_draft_index';
const MAX_STORED = 10; // draft paling baru saja; yang lama dibuang
const drafts = new Map();

// Kunci SecureStore hanya boleh huruf, angka, ".", "-", "_".
const keyFor = (sessionId) => `pahamin_draft_${String(sessionId).replace(/[^A-Za-z0-9._-]/g, '_')}`;

async function readIndex() {
  try {
    const ids = JSON.parse((await SecureStore.getItemAsync(INDEX_KEY)) || '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

const writeIndex = (ids) => SecureStore.setItemAsync(INDEX_KEY, JSON.stringify(ids)).catch(() => {});

export const getDraft = (sessionId) => drafts.get(sessionId) || '';

// Ambil draft yang tersimpan di perangkat (dipakai saat layar dibuka setelah aplikasi dimulai ulang).
export async function loadDraft(sessionId) {
  if (drafts.has(sessionId)) return drafts.get(sessionId);
  try {
    const text = (await SecureStore.getItemAsync(keyFor(sessionId))) || '';
    if (text) drafts.set(sessionId, text);
    return text;
  } catch {
    return '';
  }
}

const timers = new Map();

async function persist(sessionId) {
  const text = drafts.get(sessionId) || '';
  const ids = (await readIndex()).filter((id) => id !== sessionId);
  if (text) {
    await SecureStore.setItemAsync(keyFor(sessionId), text).catch(() => {});
    ids.push(sessionId);
    while (ids.length > MAX_STORED) {
      const old = ids.shift();
      SecureStore.deleteItemAsync(keyFor(old)).catch(() => {});
    }
  } else {
    await SecureStore.deleteItemAsync(keyFor(sessionId)).catch(() => {});
  }
  await writeIndex(ids);
}

export function setDraft(sessionId, text) {
  if (text) drafts.set(sessionId, text);
  else drafts.delete(sessionId);
  // Tulis ke perangkat setelah pengguna berhenti mengetik sejenak.
  clearTimeout(timers.get(sessionId));
  timers.set(
    sessionId,
    setTimeout(() => {
      timers.delete(sessionId);
      persist(sessionId).catch(() => {});
    }, 600),
  );
}

export async function clearDrafts() {
  drafts.clear();
  timers.forEach((t) => clearTimeout(t));
  timers.clear();
  const ids = await readIndex();
  await Promise.all(ids.map((id) => SecureStore.deleteItemAsync(keyFor(id)).catch(() => {})));
  await SecureStore.deleteItemAsync(INDEX_KEY).catch(() => {});
}
