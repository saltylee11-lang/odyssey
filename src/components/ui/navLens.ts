// An RG displacement field for the rounded glass rim. Bake it once, never
// read screen pixels or rasterise the labels on each pointer move.
function prepareRefraction(lens: HTMLElement) {
  const field = lens.querySelector("feImage");
  if (!field || field.hasAttribute("href") || !window.SVGFEDisplacementMapElement) return;
  const canvas = document.createElement("canvas");
  const radius = 80, halfStraight = 16;
  canvas.width = 2 * (radius + halfStraight);
  canvas.height = 2 * radius;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const map = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < map.height; y++) {
    const v = (y + .5 - radius) / radius;
    for (let x = 0; x < map.width; x++) {
      const dx = x + .5 - map.width / 2;
      const u = (dx - Math.max(-halfStraight, Math.min(halfStraight, dx))) / radius;
      // Leave the centre flat so a label remains readable under the thumb.
      const edge = Math.max(0, Math.min(1, (Math.hypot(u, v) - .54) / .46));
      const bend = 120 * edge ** 2;
      const i = 4 * (y * map.width + x);
      map.data[i] = 128 - u * bend;
      map.data[i + 1] = 128 - v * bend;
      map.data[i + 3] = 255;
    }
  }
  ctx.putImageData(map, 0, 0);
  field.addEventListener("error", () => { delete lens.dataset.refract; }, { once: true });
  field.setAttribute("href", canvas.toDataURL());
  lens.dataset.refract = "";
}

// Preview freely while tracking. Only the final link may start a navigation.
export function attachNavLens(nav: HTMLElement) {
  const tabs = Array.from(nav.querySelectorAll("a"));
  const lens = nav.querySelector<HTMLElement>(".nav-lens");
  if (!lens) return;
  const mobile = window.matchMedia("(max-width: 700px)");
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let drag: {
    id: number; start: number; first: number; step: number;
    top: number; bottom: number; moved: boolean; tab: HTMLAnchorElement;
  } | null = null;
  let suppressClick = false;

  function dismiss() {
    if (!drag) return;
    const { tab, id } = drag;
    drag = null;
    delete nav.dataset.tracking;
    if (tab.hasPointerCapture(id)) tab.releasePointerCapture(id);
  }

  function cancel() {
    if (!drag) return;
    suppressClick = true;
    dismiss();
  }

  nav.addEventListener("pointerdown", e => {
    if (!e.isPrimary) return;
    suppressClick = false;
    if (!mobile.matches || e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const tab = e.target instanceof Element ? e.target.closest("a") : null;
    if (!tab) return;
    const first = tabs[0].getBoundingClientRect();
    const step = tabs[1].getBoundingClientRect().left - first.left;
    const bounds = nav.getBoundingClientRect();
    drag = { id: e.pointerId, start: e.clientX, first: first.left + first.width / 2, step,
      top: bounds.top, bottom: bounds.bottom, moved: false, tab };
    tab.setPointerCapture(e.pointerId);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) prepareRefraction(lens);
    nav.style.setProperty("--track", String(tabs.indexOf(tab)));
    nav.dataset.tracking = "";
  }, options);

  function position(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    if (e.clientY < drag.top - 24 || e.clientY > drag.bottom + 24) {
      cancel();
      return;
    }
    if (!drag.moved && Math.abs(e.clientX - drag.start) < 6) return;
    drag.moved = true;
    return Math.max(0, Math.min(tabs.length - 1, (e.clientX - drag.first) / drag.step));
  }

  nav.addEventListener("pointermove", e => {
    const x = position(e);
    if (x !== undefined) nav.style.setProperty("--track", String(x));
  }, options);

  nav.addEventListener("pointerup", e => {
    if (e.pointerId !== drag?.id) return;
    const x = position(e);
    dismiss();
    if (x === undefined) return; // A tap still uses the original link.
    suppressClick = true;
    const target = tabs[Math.round(x)];
    if (target.getAttribute("aria-current") !== "page") target.click();
  }, options);

  // Pointer capture can generate a second click on the starting link. Keep
  // keyboard and programmatic activation (detail 0) available at all times.
  nav.addEventListener("click", e => {
    if (!suppressClick || e.detail === 0) return;
    suppressClick = false;
    e.preventDefault();
    e.stopPropagation();
  }, { ...options, capture: true });
  nav.addEventListener("contextmenu", e => { if (drag) e.preventDefault(); }, options);
  for (const type of ["pointercancel", "lostpointercapture"] as const) {
    nav.addEventListener(type, e => { if (e.pointerId === drag?.id) cancel(); }, options);
  }
  window.addEventListener("keydown", e => { if (e.key === "Escape") cancel(); }, options);
  window.addEventListener("blur", cancel, options);
  window.addEventListener("popstate", cancel, options);
  window.addEventListener("resize", cancel, options);
  document.addEventListener("visibilitychange", cancel, options);
  return () => { dismiss(); listeners.abort(); };
}
