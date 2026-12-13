import type { EditorProps } from "prosemirror-view";

// An IME can finish before or after the keydown that commits the candidate.
// Keep this state per editor and release it on keyup, not after a long debounce.
export function journalInputEvents(): NonNullable<EditorProps["handleDOMEvents"]> {
  let composing = false;
  let finished = -Infinity;
  let confirmed = -Infinity;

  function reset() {
    composing = false;
    finished = confirmed = -Infinity;
    return false;
  }

  return {
    compositionstart() {
      reset();
      composing = true;
      return false;
    },
    compositionend(_view, event) {
      composing = false;
      finished = event.timeStamp;
      return false;
    },
    keydown(_view, event) {
      const sinceEnd = event.timeStamp - finished;
      finished = confirmed = -Infinity;
      if (event.key !== "Enter" && event.code !== "Enter" && event.code !== "NumpadEnter") return false;
      const active = composing || event.isComposing;
      if (!active && event.keyCode !== 229 && !(sinceEnd >= 0 && sinceEnd < 50)) return false;

      // Let the IME deliver its text, bypass splitBlock and the page save shortcut.
      confirmed = event.timeStamp;
      event.stopPropagation();
      if (!active) event.preventDefault();
      return true;
    },
    beforeinput(_view, event) {
      if (event.inputType !== "insertParagraph" && event.inputType !== "insertLineBreak") return false;
      const elapsed = event.timeStamp - Math.max(finished, confirmed);
      if (!composing && !event.isComposing && !(elapsed >= 0 && elapsed < 80)) return false;
      finished = confirmed = -Infinity;
      event.preventDefault();
      return true;
    },
    keyup() {
      finished = confirmed = -Infinity;
      return false;
    },
    blur: reset,
    pointerdown: reset,
  };
}
