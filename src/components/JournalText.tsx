export function JournalText({ children, className = "journal-prose" }: { children: string; className?: string }) {
  return <div className={`journal-paragraphs ${className}`}>
    {children.split(/\r\n|[\n\r]/).map((line, index) => <p key={index}>{line}</p>)}
  </div>;
}
