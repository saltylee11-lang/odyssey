import { writeFileSync } from 'node:fs';
import lunar from 'lunar-javascript';

// Keep the runtime table small: a negative length identifies the repeated (leap) month.
const rows = [];
for (let year = 1800; year <= 2200; year++) {
  const start = lunar.Lunar.fromYmd(year, 1, 1).getSolar().toYmd();
  const lengths = lunar.LunarYear.fromYear(year).getMonthsInYear().map(month =>
    month.getDayCount() * Math.sign(month.getMonth()));
  rows.push('  "' + year + '": ' + JSON.stringify({ start, lengths }));
}
writeFileSync(new URL('../src/lib/calendar/lunar-months.json', import.meta.url), '{\n' + rows.join(',\n') + '\n}\n');
