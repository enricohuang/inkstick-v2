type DatePart = { literal: string } | { token: string; count: number };
const patternLetters = 'GyYMLwWDdFEuaHkKhmsSzZX';
const secondsPerDay = 86400;
const gregorianLocale = 'en-US-u-ca-gregory-nu-latn';
const formatters = new Map<string, Intl.DateTimeFormat>();

export interface CalendarOptions {
  locale?: string;
  timeZone?: string;
}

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

function formatter(locale: string, timeZone: string, format: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify([locale, timeZone, format]);
  const existing = formatters.get(key);
  if (existing) return existing;
  const value = new Intl.DateTimeFormat(locale, { ...format, timeZone });
  if (formatters.size === 64) formatters.delete(formatters.keys().next().value!);
  formatters.set(key, value);
  return value;
}

export function calendarTimeZone(timeZone: string): void {
  formatter('en-US', timeZone, {});
}

export function checkCalendarOptions(input: CalendarOptions): void {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new RangeError('Runtime options must be an object.');
  for (const value of [input.locale, input.timeZone]) {
    if (value !== undefined && (typeof value !== 'string' || value.length > 256)) {
      throw new RangeError('Runtime locale/timeZone must be strings of at most 256 characters.');
    }
  }
  try {
    formatter(input.locale ?? 'en-US', input.timeZone ?? 'UTC', {});
  } catch {
    throw new RangeError('Invalid runtime locale or timeZone; use a BCP 47 locale and an IANA zone.');
  }
}

function field(date: Date, locale: string, zone: string, options: Intl.DateTimeFormatOptions, type: Intl.DateTimeFormatPartTypes): string {
  return formatter(locale, zone, options).formatToParts(date).find(part => part.type === type)?.value ?? '';
}

const englishZoneAbbreviations: Record<string, string> = {
  'Asia/Calcutta': 'IST', 'Asia/Kolkata': 'IST', 'Asia/Tokyo': 'JST',
  'Asia/Shanghai': 'CST', 'Asia/Hong_Kong': 'HKT', 'Asia/Singapore': 'SGT', 'Asia/Seoul': 'KST',
};

function englishZoneName(date: Date, zone: string, width: 'short' | 'long'): string {
  const format = { timeZoneName: width };
  const name = field(date, 'en-US', zone, format, 'timeZoneName');
  if (width === 'long' || zone === 'GMT' || !name.startsWith('GMT')) return name;
  const regional = field(date, 'en-GB', zone, format, 'timeZoneName');
  return englishZoneAbbreviations[zone] ?? (regional.startsWith('GMT') ? name : regional);
}

function civilFields(date: Date, timeZone: string) {
  if (timeZone === 'UTC') return {
    year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(),
    hour: date.getUTCHours(), minute: date.getUTCMinutes(), second: date.getUTCSeconds(),
  };
  const parts = formatter(gregorianLocale, timeZone, {
    year: 'numeric', month: 'numeric', day: 'numeric', era: 'short',
    hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23',
  }).formatToParts(date);
  const value = (name: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === name)?.value;
  const year = Number(value('year'));
  return {
    year: value('era') === 'BC' ? 1 - year : year, month: Number(value('month')), day: Number(value('day')),
    hour: Number(value('hour')), minute: Number(value('minute')), second: Number(value('second')),
  };
}

const utcSunday = (at: number): number => at - new Date(at * 1000).getUTCDay() * secondsPerDay;
const digits = (value: number, width: number) => String(value).padStart(width, '0');

export function formatEnglishCalendarDate(at: number, pattern: string, timeZone = 'UTC'): string {
  const date = new Date(at * 1000);
  if (!Number.isFinite(date.getTime())) throw new RangeError('Date coordinate exceeds the supported UTC calendar.');
  const { year, month, day, hour, minute, second } = civilFields(date, timeZone);
  const yearStart = utcCalendarSeconds(year, 1, 1);
  const today = utcCalendarSeconds(year, month, day);
  const weekday = new Date(today * 1000).getUTCDay();
  // Compare this instant with its displayed wall time interpreted on a UTC
  // calendar. Deriving the offset per instant handles daylight-saving changes.
  const offset = Math.round((today + hour * 3600 + minute * 60 + second - Math.floor(date.getTime() / 1000)) / 60);
  const zoneHours = (offset < 0 ? '-' : '+') + digits(Math.floor(Math.abs(offset) / 60), 2);
  const zoneMinutes = digits(Math.abs(offset) % 60, 2);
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
    m: minute, s: second, S: date.getUTCMilliseconds(),
  };
  return calendarDatePattern(pattern).map(part => {
    if ('literal' in part) return part.literal;
    const { token, count } = part;
    switch (token) {
      case 'G': return year > 0 ? 'AD' : 'BC';
      case 'M':
      case 'L': return count < 3 ? digits(month, count)
        : formatter('en-US', timeZone, { month: count === 3 ? 'short' : 'long' }).format(date);
      case 'E': return formatter('en-US', timeZone, { weekday: count < 4 ? 'short' : 'long' }).format(date);
      case 'a': return hour < 12 ? 'AM' : 'PM';
      case 'z': return englishZoneName(date, timeZone, count < 4 ? 'short' : 'long');
      case 'Z': return zoneHours + zoneMinutes;
      case 'X': return offset === 0 ? 'Z' : zoneHours + (count === 1 ? '' : (count === 2 ? '' : ':') + zoneMinutes);
      case 'y':
      case 'Y': return digits(count === 2 ? values[token]! % 100 : values[token]!, count);
      default: return digits(values[token]!, count);
    }
  }).join('');
}
