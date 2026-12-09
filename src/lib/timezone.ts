export const DEFAULT_SYSTEM_TIMEZONE = 'Asia/Kolkata';

export interface TimezoneOption {
  value: string;
  label: string;
  shortCode: string;
}

export const SYSTEM_TIMEZONE_OPTIONS: TimezoneOption[] = [
  { value: 'Asia/Kolkata', label: 'India Standard Time — IST (UTC+05:30) [Asia/Kolkata]', shortCode: 'IST' },
  { value: 'UTC', label: 'Coordinated Universal Time — UTC (UTC+00:00)', shortCode: 'UTC' },
  { value: 'Asia/Dubai', label: 'Gulf Standard Time — GST (UTC+04:00) [Asia/Dubai]', shortCode: 'GST' },
  { value: 'Asia/Singapore', label: 'Singapore Standard Time — SGT (UTC+08:00) [Asia/Singapore]', shortCode: 'SGT' },
  { value: 'Asia/Tokyo', label: 'Japan Standard Time — JST (UTC+09:00) [Asia/Tokyo]', shortCode: 'JST' },
  { value: 'Europe/London', label: 'British Time — GMT/BST [Europe/London]', shortCode: 'GMT/BST' },
  { value: 'Europe/Berlin', label: 'Central European Time — CET/CEST [Europe/Berlin]', shortCode: 'CET' },
  { value: 'America/New_York', label: 'US Eastern Time — ET [America/New_York]', shortCode: 'ET' },
  { value: 'America/Chicago', label: 'US Central Time — CT [America/Chicago]', shortCode: 'CT' },
  { value: 'America/Los_Angeles', label: 'US Pacific Time — PT [America/Los_Angeles]', shortCode: 'PT' },
  { value: 'Australia/Sydney', label: 'Australian Eastern Time — AET [Australia/Sydney]', shortCode: 'AET' },
];

let activeSystemTimezone: string = DEFAULT_SYSTEM_TIMEZONE;

/**
 * Validate an IANA timezone string and fall back to Asia/Kolkata (IST).
 */
export function resolveSystemTimezone(timeZone?: string | null): string {
  const candidate = (timeZone || activeSystemTimezone || DEFAULT_SYSTEM_TIMEZONE).trim();
  if (!candidate) return DEFAULT_SYSTEM_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return DEFAULT_SYSTEM_TIMEZONE;
  }
}

/**
 * Sync the global module timezone setting whenever SystemSettings loads or updates.
 */
export function setActiveSystemTimezone(timeZone?: string | null): string {
  activeSystemTimezone = resolveSystemTimezone(timeZone);
  return activeSystemTimezone;
}

export function getActiveSystemTimezone(): string {
  return activeSystemTimezone || DEFAULT_SYSTEM_TIMEZONE;
}

function toValidDate(dateInput?: Date | string | number | null): Date {
  if (dateInput === undefined || dateInput === null || dateInput === '') return new Date();
  if (dateInput instanceof Date) return isNaN(dateInput.getTime()) ? new Date() : dateInput;
  const parsed = new Date(dateInput);
  return isNaN(parsed.getTime()) ? new Date() : parsed;
}

/**
 * Extract date/time parts in the configured system timezone.
 */
export function getTimezoneClockParts(
  dateInput?: Date | string | number | null,
  timeZone?: string | null
): {
  year: string;
  month: string;
  day: string;
  hour: number;
  minute: number;
  second: number;
  isoDate: string;
  totalMinutes: number;
} {
  const tz = resolveSystemTimezone(timeZone);
  const date = toValidDate(dateInput);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hour = parseInt(get('hour'), 10) % 24;
  const minute = parseInt(get('minute'), 10) % 60;
  const second = parseInt(get('second'), 10) % 60;

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    isoDate: `${year}-${month}-${day}`,
    totalMinutes: hour * 60 + minute,
  };
}

/**
 * Standard function: return YYYY-MM-DD in the configured system timezone (default IST).
 */
export function getTodayIsoInTimezone(
  timeZone?: string | null,
  dateInput?: Date | string | number | null
): string {
  return getTimezoneClockParts(dateInput, timeZone).isoDate;
}

/**
 * Add days to a YYYY-MM-DD date string or timezone-aware today and return YYYY-MM-DD.
 */
export function shiftIsoDate(baseIsoDate: string, deltaDays: number): string {
  const clean = baseIsoDate.split('T')[0];
  const [y, m, d] = clean.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return baseIsoDate;
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return utc.toISOString().split('T')[0];
}

/**
 * Format time in the configured system timezone, honoring 12h / 24h setting.
 */
export function formatTimeInTimezone(
  dateInput?: Date | string | number | null,
  timeZone?: string | null,
  options?: { includeSeconds?: boolean; timeFormat?: string; hour12?: boolean }
): string {
  const tz = resolveSystemTimezone(timeZone);
  const date = toValidDate(dateInput);
  const hour12 =
    typeof options?.hour12 === 'boolean'
      ? options.hour12
      : options?.timeFormat
      ? options.timeFormat !== '24 Hours'
      : true;

  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    ...(options?.includeSeconds ? { second: '2-digit' } : {}),
    hour12,
  }).format(date);
}

/**
 * Format a date string or timestamp in the configured system timezone.
 * Pure YYYY-MM-DD calendar dates are preserved as calendar dates without timezone day-shift.
 */
export function formatDateInTimezone(
  dateInput?: string | Date | null,
  timeZone?: string | null,
  style: 'short' | 'medium' | 'ddmmyyyy' | 'iso' = 'medium'
): string {
  if (!dateInput) return '-';
  const tz = resolveSystemTimezone(timeZone);

  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [y, m, d] = dateInput.trim().split('-').map((n) => parseInt(n, 10));
    const safeUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    if (style === 'iso') return dateInput.trim();
    if (style === 'ddmmyyyy') {
      return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
    }
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
      ...(style === 'medium' ? { year: 'numeric' } : {}),
    }).format(safeUtc);
  }

  const parsed = typeof dateInput === 'string' || dateInput instanceof Date ? new Date(dateInput) : null;
  if (!parsed || isNaN(parsed.getTime())) return typeof dateInput === 'string' ? dateInput : '-';

  if (style === 'iso') {
    return getTodayIsoInTimezone(tz, parsed);
  }
  if (style === 'ddmmyyyy') {
    const parts = getTimezoneClockParts(parsed, tz);
    return `${parts.day}/${parts.month}/${parts.year}`;
  }
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    month: 'short',
    day: 'numeric',
    ...(style === 'medium' ? { year: 'numeric' } : {}),
  }).format(parsed);
}

/**
 * Format full date + time in the configured system timezone.
 */
export function formatDateTimeInTimezone(
  dateInput?: Date | string | number | null,
  timeZone?: string | null,
  timeFormat?: string
): string {
  const tz = resolveSystemTimezone(timeZone);
  const date = toValidDate(dateInput);
  const hour12 = timeFormat ? timeFormat !== '24 Hours' : true;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12,
  }).format(date);
}

/**
 * Format Month + Year (e.g., "December 2026") in the configured system timezone.
 */
export function formatMonthYearInTimezone(
  dateInput?: Date | string | number | null,
  timeZone?: string | null
): string {
  const tz = resolveSystemTimezone(timeZone);
  const date = toValidDate(dateInput);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    month: 'long',
    year: 'numeric',
  }).format(date);
}

/**
 * Format Weekday + Date header (e.g., "Wednesday, 9 Dec. 2026") in the configured system timezone.
 */
export function formatHeaderDateInTimezone(
  dateInput?: Date | string | number | null,
  timeZone?: string | null
): string {
  const tz = resolveSystemTimezone(timeZone);
  const date = toValidDate(dateInput);
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long' }).format(date);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).formatToParts(date);
  const day = parts.find((p) => p.type === 'day')?.value || '';
  const month = parts.find((p) => p.type === 'month')?.value || '';
  const year = parts.find((p) => p.type === 'year')?.value || '';
  return `${weekday}, ${day} ${month}. ${year}`;
}

/**
 * Format short weekday ("Mon", "Tue") in the configured system timezone.
 */
export function formatWeekdayInTimezone(
  dateInput?: Date | string | number | null,
  timeZone?: string | null
): string {
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const [y, m, d] = dateInput.trim().split('-').map((n) => parseInt(n, 10));
    return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(
      new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
    );
  }
  const tz = resolveSystemTimezone(timeZone);
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(toValidDate(dateInput));
}

/**
 * Return a short display code like "IST", "UTC", "GST", etc.
 */
export function getTimezoneShortName(timeZone?: string | null): string {
  const tz = resolveSystemTimezone(timeZone);
  const preset = SYSTEM_TIMEZONE_OPTIONS.find((opt) => opt.value === tz);
  if (preset) return preset.shortCode;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'short',
    }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value || tz;
  } catch {
    return 'IST';
  }
}
