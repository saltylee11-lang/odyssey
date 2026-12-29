"use client";

import { useEffect, useRef, useState } from "react";
import { useToast } from "./Toast";

export function CopyEntryButton({ content }: { content: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const reset = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const current = useRef(0);

  useEffect(() => () => {
    current.current++;
    clearTimeout(reset.current);
  }, []);

  async function copy() {
    const request = ++current.current;
    clearTimeout(reset.current);
    try {
      await navigator.clipboard.writeText(content);
      if (request !== current.current) return;
      setCopied(true);
      reset.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      if (request !== current.current) return;
      setCopied(false);
      toast("复制失败，请选中正文后手动复制。", "error");
    }
  }

  return <button type="button" className="copy-entry" onClick={copy} disabled={!content}
    aria-label="复制日记正文" title={copied ? "已复制" : "复制日记正文"} data-copied={copied}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {copied ? <path d="m5 12 4.5 4.5L19 7"/> : <>
        <rect x="8.5" y="8.5" width="12" height="12" rx="3"/>
        <path d="M15.5 5.5a3 3 0 0 0-2.83-2H6.5a3 3 0 0 0-3 3v6.17a3 3 0 0 0 2 2.83"/>
      </>}
    </svg>
    <span className="sr-only" role="status">{copied ? "已复制正文" : ""}</span>
  </button>;
}
