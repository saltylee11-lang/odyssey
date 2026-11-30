"use client";

import { useLayoutEffect, useRef, type RefObject, type TextareaHTMLAttributes } from "react";

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & { inputRef?: RefObject<HTMLTextAreaElement | null> };

export function GrowingTextarea({ inputRef, className = "", value, ...props }: Props) {
  const localRef = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? localRef;
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field || CSS.supports("field-sizing", "content")) return;
    // Older browsers need a measurement when a draft loads, wraps or shrinks.
    let width = field.clientWidth;
    function resize() {
      if (!field?.isConnected) return;
      field.style.height = "auto";
      field.style.height = (field.scrollHeight + field.offsetHeight - field.clientHeight) + "px";
    }
    resize();
    const observer = new ResizeObserver(() => {
      if (field.clientWidth === width) return;
      width = field.clientWidth;
      resize();
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [ref, value]);
  return <textarea {...props} value={value} ref={ref} className={`growing-textarea ${className}`} />;
}
