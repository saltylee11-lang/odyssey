// A tab conflict is normally kept in sessionStorage. Keep its trial copy
// addressable from the tab that will eventually register this notebook.
export const trialVariantPrefix = 'odyssey:trial:draft-copy:';
const sessionId = 'odyssey:trial-tab-id';
export function mirrorTrialDraft(key: string, raw: string | null, active = false) {
  let id = sessionStorage.getItem(sessionId);
  if (!id && !raw) return;
  if (!id) { id=crypto.randomUUID(); sessionStorage.setItem(sessionId,id); }
  const slot = trialVariantPrefix + id + ':' + key;
  if (raw) localStorage.setItem(slot,JSON.stringify({key,raw,active}));
  else localStorage.removeItem(slot);
}
