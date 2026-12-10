// PLACEHOLDER until the outro screen exists: "Remind me" on the last scroll downloads one
// calendar file (.ics) with every event from src/data/events.ts.
//
// Times are Asia/Kolkata (IST, UTC+5:30, no daylight saving). Each event is assumed to last
// 2 hours. A time without a clock time that says "midnight" (the Pheras) is set to 23:59 that day.

import type { WeddingDay } from '../data/events';

const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const pad = (n: number) => String(n).padStart(2, '0');

// "26 January 2027" -> [2027, 0, 26]
function parseDate(s: string): [number, number, number] | null {
  const m = s.trim().match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  const mon = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
  return m && mon >= 0 ? [+m[3], mon, +m[1]] : null;
}

// "From 12:30 PM onwards" -> [12, 30]; "At midnight" -> [23, 59]
function parseTime(s: string): [number, number] | null {
  const m = s.match(/(\d{1,2}):(\d{2})\s*([AP])\.?M/i);
  if (m) {
    let h = +m[1] % 12;
    if (m[3].toUpperCase() === 'P') h += 12;
    return [h, +m[2]];
  }
  return /midnight/i.test(s) ? [23, 59] : null;
}

// Local (floating) date-time string, with plain calendar arithmetic done in UTC.
const stamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`;

const escape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

// Fold lines at 75 octets (RFC 5545), never splitting a character.
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = '', cur = '', bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (bytes + b > 75) { out += cur + '\r\n '; cur = ''; bytes = 1; }
    cur += ch; bytes += b;
  }
  return out + cur;
}

export function buildIcs(days: WeddingDay[]): string {
  const now = stamp(new Date()) + 'Z';   // a real UTC instant here, hence the Z
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wedding Invite//Events//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Kolkata',
    'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0530', 'TZOFFSETTO:+0530', 'TZNAME:IST', 'END:STANDARD',
    'END:VTIMEZONE',
  ];
  days.forEach((day, di) => {
    const date = parseDate(day.date);
    if (!date) return;
    day.events.forEach((ev, ei) => {
      const time = parseTime(ev.time);
      if (!time) return;
      const start = new Date(Date.UTC(date[0], date[1], date[2], time[0], time[1]));
      const end = new Date(start.getTime() + 2 * 3600_000);
      lines.push(
        'BEGIN:VEVENT',
        `UID:wedding-${date[0]}${pad(date[1] + 1)}${pad(date[2])}-${di}-${ei}@invite`,
        `DTSTAMP:${now}`,
        `DTSTART;TZID=Asia/Kolkata:${stamp(start)}`,
        `DTEND;TZID=Asia/Kolkata:${stamp(end)}`,
        `SUMMARY:${escape(ev.name)}`,
        `DESCRIPTION:${escape(`${ev.hindi} · ${day.dayName}, ${day.date} · ${ev.time}`)}`,
        ...(day.venue ? [`LOCATION:${escape(day.venue)}`] : []),
        'END:VEVENT',
      );
    });
  });
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function downloadIcs(days: WeddingDay[], filename = 'wedding-events.ics') {
  const blob = new Blob([buildIcs(days)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
