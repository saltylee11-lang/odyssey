import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import type { CloudWord } from './words';
import styles from './atlas.module.css';

type Box = { x: number; y: number; width: number; height: number };

// At each word edge, find the nearest free rectangle to the centre of the cloud.
function pack(sizes: Pick<Box, 'width' | 'height'>[], width: number) {
  const boxes: Box[] = [];
  const gap = width < 480 ? 4 : 6;
  const aspect = width < 480 ? 1.2 : 2.1;
  for (const size of sizes) {
    const halfW = size.width / 2, halfH = size.height / 2;
    const limit = Math.max(0, width / 2 - halfW);
    const levels = [0];
    for (const b of boxes) {
      const apart = (b.height + size.height) / 2 + gap;
      levels.push(b.y - apart, b.y + apart);
    }
    let best = Infinity, x = 0, y = 0;
    for (const cy of levels) {
      const yCost = (cy * aspect) ** 2;
      if (yCost >= best) continue;
      const row = boxes.filter(b => Math.abs(cy - b.y) < halfH + b.height / 2 + gap);
      const candidates = [0];
      for (const b of row) {
        const apart = halfW + b.width / 2 + gap;
        candidates.push(b.x - apart, b.x + apart);
      }
      for (const cx of candidates) {
        const cost = cx * cx + yCost;
        if (Math.abs(cx) > limit || cost >= best) continue;
        if (row.some(b => Math.abs(cx - b.x) < halfW + b.width / 2 + gap)) continue;
        x = cx; y = cy; best = cost;
      }
    }
    boxes.push({ ...size, x, y });
  }
  return boxes;
}

export function PackedCloud({ words, select }: { words: CloudWord[]; select: (word: string) => void }) {
  const stage = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const buttons = Array.from(element.querySelectorAll('button'));
    let width = 0, mounted = true;
    function layout() {
      if (!element || !mounted || !element.clientWidth) return;
      width = element.clientWidth;
      element.dataset.packed = 'true';
      const boxes = pack(buttons.map(b => ({ width: b.offsetWidth, height: b.offsetHeight })), width - 16);
      const top = Math.min(...boxes.map(b => b.y - b.height / 2));
      const bottom = Math.max(...boxes.map(b => b.y + b.height / 2));
      element.style.height = (bottom - top + 32) + 'px';
      boxes.forEach((b, i) => {
        const button = buttons[i];
        button.style.left = (width / 2 + b.x - b.width / 2) + 'px';
        button.style.top = (16 + b.y - b.height / 2 - top) + 'px';
        button.style.setProperty('--origin', b.x < -width / 4 ? 'left' : b.x > width / 4 ? 'right' : 'center');
      });
    }
    layout();
    const observer = new ResizeObserver(() => { if (element.clientWidth !== width) layout(); });
    observer.observe(element);
    void document.fonts.ready.then(layout);
    return () => { mounted = false; observer.disconnect(); };
  }, [words]);

  const min = Math.log(words[words.length - 1].count), max = Math.log(words[0].count);
  return <div className={styles.cloud} ref={stage} role="group" aria-label="日记高频词">
    {words.map(({ text, count }) => {
      const weight = max === min ? 0.5 : (Math.log(count) - min) / (max - min);
      return <button type="button" key={text} style={{ '--weight': weight } as CSSProperties}
        aria-label={`${text}，出现 ${count} 次，搜索日记`} title={`${text} · ${count} 次`} onClick={() => select(text)}>
        <span>{text}</span>
      </button>;
    })}
  </div>;
}
