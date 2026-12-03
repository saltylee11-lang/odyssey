export function journalKeyName(trial: boolean) {
  return trial ? 'odyssey:trial:ai-key' : 'odyssey_api_key';
}
export function readJournalKey(trial: boolean) {
  try { return localStorage.getItem(journalKeyName(trial)) ?? ''; } catch { return ''; }
}
export function subscribeKey(update: () => void) {
  window.addEventListener('storage',update);
  window.addEventListener('odyssey-key',update);
  return () => { window.removeEventListener('storage',update); window.removeEventListener('odyssey-key',update); };
}
