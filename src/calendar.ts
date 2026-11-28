type DatePart = { literal: string } | { token: string; count: number };
const patternLetters = 'GyYMLwWDdFEuaHkKhmsSzZX';
const secondsPerDay = 86400;

/** Java SE 21 SimpleDateFormat, “Date and Time Patterns”. Repeated
 * pattern letters select width. Quoted spans and doubled quotes
 * contribute literal text.
 * https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/SimpleDateFormat.html */
export function calendarDatePattern(pattern: string): DatePart[] {
  const parts: DatePart[] = [];
  let quoted = false;
  let literal = '';
  function flush(): void {
    if (literal) parts.push({ literal });
    literal = '';
  }
  for (let index = 0; index < pattern.length;) {
    const token = pattern[index++]!;
    if (token === "'") {
      if (pattern[index] === "'") {
        literal += token;
        index++;
      } else quoted = !quoted;
      continue;
    }
    if (quoted || !/[A-Za-z]/.test(token)) {
      literal += token;
      continue;
    }
    flush();
    if (!patternLetters.includes(token)) throw new RangeError('Unknown date-format letter "' + token + '".');
    const start = index - 1;
    while (pattern[index] === token) index++;
    const count = index - start;
    if (token === 'X' && count > 3) throw new RangeError('ISO timezone formats permit at most three X letters.');
    parts.push({ token, count });
  }
  if (quoted) throw new RangeError('Unclosed date-format literal.');
  flush();
  return parts;
}

export function utcCalendarSeconds(year: number, month: number, day: number): number {
  // Setting the full year avoids the Date.UTC shorthand for years 0–99.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getTime() / 1000;
}

const longMonths = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long' });
const shortMonths = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' });
const longWeekdays = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' });
const shortWeekdays = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' });
const utcSunday = (at: number): number => at - new Date(at * 1000).getUTCDay() * secondsPerDay;
const digits = (value: number, width: number) => String(value).padStart(width, '0');

export function formatUtcCalendarDate(at: number, pattern: string): string {
  const date = new Date(at * 1000);
  if (!Number.isFinite(date.getTime())) throw new RangeError('Date coordinate exceeds the supported UTC calendar.');
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hour = date.getUTCHours();
  const weekday = date.getUTCDay();
  const yearStart = utcCalendarSeconds(year, 1, 1);
  const today = utcCalendarSeconds(year, month, day);
  // English/US weeks start on Sunday and admit the first partial week.
  // Late December can therefore belong to the following week-based year.
  const weekYear = today >= utcSunday(utcCalendarSeconds(year + 1, 1, 1)) ? year + 1 : year;
  const yearOfEra = year > 0 ? year : 1 - year;
  const values: Record<string, number> = {
    y: yearOfEra, Y: yearOfEra + weekYear - year, u: weekday || 7, d: day,
    D: (today - yearStart) / secondsPerDay + 1,
    w: Math.floor((today - utcSunday(utcCalendarSeconds(weekYear, 1, 1))) / (secondsPerDay * 7)) + 1,
    W: Math.floor((today - utcSunday(utcCalendarSeconds(year, month, 1))) / (secondsPerDay * 7)) + 1,
    F: Math.floor((day - 1) / 7) + 1,
    H: hour, k: hour || 24, K: hour % 12, h: hour % 12 || 12,
    m: date.getUTCMinutes(), s: date.getUTCSeconds(), S: date.getUTCMilliseconds(),
  };
  return calendarDatePattern(pattern).map(part => {
    if ('literal' in part) return part.literal;
    const { token, count } = part;
    switch (token) {
      case 'G': return year > 0 ? 'AD' : 'BC';
      case 'M':
      case 'L': return count < 3 ? digits(month, count) : (count === 3 ? shortMonths : longMonths).format(date);
      case 'E': return (count < 4 ? shortWeekdays : longWeekdays).format(date);
      case 'a': return hour < 12 ? 'AM' : 'PM';
      case 'z': return count < 4 ? 'UTC' : 'Coordinated Universal Time';
      case 'Z': return '+0000';
      case 'X': return 'Z';
      case 'y':
      case 'Y': return digits(count === 2 ? values[token]! % 100 : values[token]!, count);
      default: return digits(values[token]!, count);
    }
  }).join('');
}
