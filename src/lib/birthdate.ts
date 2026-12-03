// Positive when the displayed birthday is later than the original date used by stored day numbers.
export function journalDayOffset(birthdate: string, origin: string) {
  return (Date.parse(birthdate) - Date.parse(origin)) / 86_400_000;
}

export function shanghaiDate() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

export function remainingBirthdateChanges(year: number | null, used: number, today: string) {
  return Number(today.slice(0, 4)) === year ? Math.max(0, 2 - used) : 2;
}
