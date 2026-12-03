export function journalKeyName(trial: boolean, owner?: string) {
  if (trial) return 'odyssey:trial:ai-key';
  return owner ? 'odyssey:account-key:' + owner : 'odyssey_api_key';
}
export function readJournalKey(trial: boolean, owner?: string) {
  try { return localStorage.getItem(journalKeyName(trial, owner)) ?? (!trial ? localStorage.getItem('odyssey_api_key') : null) ?? ''; } catch { return ''; }
}
export function subscribeKey(update: () => void) {
  window.addEventListener('storage',update);
  window.addEventListener('odyssey-key',update);
  return () => { window.removeEventListener('storage',update); window.removeEventListener('odyssey-key',update); };
}
