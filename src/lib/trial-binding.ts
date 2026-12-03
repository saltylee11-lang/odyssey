// One explicit registration can claim this browser's trial notebook.
export const bindingKey = 'odyssey:trial:binding';
export type TrialBinding = { source: string; email: string; phase: 'waiting' | 'syncing' | 'done' };

export function readBinding(): TrialBinding | null {
  const raw = localStorage.getItem(bindingKey);
  return raw ? JSON.parse(raw) : null;
}
export function setBinding(binding: TrialBinding | null) {
  if (binding) localStorage.setItem(bindingKey, JSON.stringify(binding));
  else localStorage.removeItem(bindingKey);
  window.dispatchEvent(new Event('odyssey-trial'));
}
export function beginRegistration(email: string) {
  const target = email.trim().toLowerCase();
  const prior = readBinding();
  if (prior) {
    if (prior.email !== target || prior.phase !== 'waiting') throw Error('这本日记已选择注册邮箱，请回到本地试用查看。');
    return prior;
  }
  const binding: TrialBinding = { email:target, source:crypto.randomUUID(), phase:'waiting' };
  setBinding(binding);
  return binding;
}
export function assertTrialWritable() {
  const binding = readBinding();
  if (binding && binding.phase !== 'waiting') throw Error('这本试用日记正在转入账号，请在账号中继续。');
}
