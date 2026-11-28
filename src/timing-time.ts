import type { TimingTimeFormat } from './model.js';
import { formatCalendarDate, type CalendarOptions } from './calendar.js';

export { calendarDatePattern as timingDatePattern, utcCalendarSeconds as normalizeTimingDate } from './calendar.js';

export function timingX(projection: { xOrigin: number; scale: number; startTime: number; plotStartTime?: number }, at: number): number {
  return projection.xOrigin + (at - (projection.plotStartTime ?? projection.startTime)) * projection.scale;
}

/** PlantUML Timing, “Using Time and Date”. Elapsed time labels use
 * H:mm:ss independently of the process locale and timezone.
 * https://plantuml.com/timing-diagram#using-time-and-date */
export function formatTimingTime(at: number, format?: TimingTimeFormat): string {
  if (!format) return String(Number(at.toPrecision(10)));
  if (format.kind === 'date') return formatTimingDate(at, format.pattern, { timeZone: format.timeZone });
  const seconds = Math.floor(Math.abs(at));
  const pad = (number: number) => String(number).padStart(2, '0');
  return (at < 0 ? '-' : '') + Math.floor(seconds / 3600) + ':' +
    pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
}

export function formatTimingDate(at: number, pattern = 'MM/dd', options: Pick<CalendarOptions, 'timeZone'> = {}): string {
  return formatCalendarDate(at, pattern, { timeZone: options.timeZone, locale: 'en-US' });
}
