export function Brand() {
  return <span className="brand">
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true">
      <circle cx="16" cy="16" r="11" opacity=".5" />
      <path d="M16 1l2.2 12.8L31 16l-12.8 2.2L16 31l-2.2-12.8L1 16l12.8-2.2Z" fill="currentColor" />
      <path d="m6 6 6 6m8 8 6 6M6 26l6-6m8-8 6-6" />
    </svg>
    <span>奥德赛</span><em lang="en">Odyssey</em>
  </span>;
}
