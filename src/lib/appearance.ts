// Device preferences are shared across pages and tabs, including local trial.
// Only the four display values are stored. Journal data never enters this key.
export type Appearance = {
  mode: "light" | "dark" | "system";
  transparency: number;
  size: number;
  bold: boolean;
};
export const defaults: Appearance = { mode: "system", transparency: 55, size: 100, bold: false };
const key = "odyssey:appearance:v1";
const update = "odyssey:appearance";
const initial = JSON.stringify(defaults);

// Runs before first paint, so a saved night theme also covers a hard refresh.
export const appearanceBoot = `(() => {
  const root = document.documentElement;
  const media = matchMedia("(prefers-color-scheme: dark)");
  const fallback = ${initial};
  const key = "${key}";
  function theme() {
    root.dataset.theme = root.dataset.mode === "system" ? (media.matches ? "dark" : "light") : root.dataset.mode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = root.dataset.theme === "dark" ? "#0c1118" : "#ffffff";
  }
  function apply(data) {
    const p = data || {};
    const clamp = (n, lo, hi, def) => Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
    const mode = p.mode === "dark" || p.mode === "light" ? p.mode : "system";
    const size = clamp(p.size, 90, 130, fallback.size);
    const transparency = clamp(p.transparency, 0, 100, fallback.transparency);
    const bold = p.bold === true;
    root.dataset.mode = mode;
    root.dataset.bold = String(bold);
    root.style.setProperty("--type-scale", size / 100);
    root.style.setProperty("--clarity", transparency / 100);
    root.dataset.appearance = JSON.stringify({ mode, transparency, size, bold });
    theme();
  }
  function read() {
    try { apply(JSON.parse(localStorage.getItem(key))); } catch { apply(fallback); }
  }
  read();
  media.addEventListener("change", theme);
  window.addEventListener("pageshow", theme);
  window.addEventListener("storage", event => { if (!event.key || event.key === key) read(); });
  window.addEventListener("${update}", event => apply(event.detail));
})();`;

export const snapshot = () => document.documentElement.dataset.appearance || initial;
export const serverSnapshot = () => initial;
export function subscribe(listener: () => void) {
  window.addEventListener(update, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(update, listener);
    window.removeEventListener("storage", listener);
  };
}
export function setAppearance(changes: Partial<Appearance>) {
  const value = { ...JSON.parse(snapshot()), ...changes };
  window.dispatchEvent(new CustomEvent(update, { detail: value }));
  try {
    localStorage.setItem(key, snapshot());
    return true;
  } catch { return false; }
}
