// Date lines derived from src/data/events.ts, so the card never disagrees with the scrolls.

import type { WeddingDay } from '../data/events';

// "26 January 2027" -> { day: '26', monthYear: 'January 2027', dayMonth: '26 January' }
export function splitDate(date: string) {
  const [day, ...rest] = date.trim().split(/\s+/);
  return { day, monthYear: rest.join(' '), dayMonth: `${day} ${rest[0] ?? ''}`.trim() };
}

// All days in one line: "26 · 27 · 28 January 2027" when they share a month and year,
// otherwise each date in full.
export function datesLine(days: WeddingDay[]): string {
  const parts = days.map(d => splitDate(d.date));
  const same = parts.every(p => p.monthYear === parts[0].monthYear);
  return same ? `${parts.map(p => p.day).join(' · ')} ${parts[0].monthYear}` : days.map(d => d.date).join(' · ');
}
