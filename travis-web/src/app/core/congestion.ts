import { DeviceType, NoticeType, Outlook, Status, Thresholds } from './models';

export const DEFAULT_THRESHOLDS: Thresholds = { free_max: 39, moderate_max: 74 };

/** CSS variable for a status shape, bar or ring. Never use it for text: pair it with <app-status>. */
const COLOR_VARS: Record<Status, string> = {
  'Free Flow': '--free',
  Moderate: '--moderate',
  Heavy: '--heavy',
  'No data': '--none',
};

export const colorVar = (status: Status) => COLOR_VARS[status];
export const colorOf = (status: Status) => `var(${COLOR_VARS[status]})`;

export const sameThresholds = (a: Thresholds, b: Thresholds) =>
  a.free_max === b.free_max && a.moderate_max === b.moderate_max;

export function statusOf(pct: number, t: Thresholds): Status {
  if (pct <= t.free_max) return 'Free Flow';
  return pct <= t.moderate_max ? 'Moderate' : 'Heavy';
}

export const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

export function average(values: number[]): number | null {
  return values.length ? Math.round(values.reduce((sum, v) => sum + v, 0) / values.length) : null;
}

export function formatAgo(sec: number | null): string {
  if (sec === null) return '—';
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  return `${Math.floor(sec / 3600)}h ago`;
}

export const DEVICE_TYPES: { value: DeviceType; label: string }[] = [
  { value: 'esp32', label: 'ESP32 Microcontroller' },
  { value: 'ultrasonic', label: 'Ultrasonic Sensor (HC-SR04)' },
  { value: 'lcd', label: 'LCD Display' },
  { value: 'other', label: 'Other' },
];

export const deviceLabel = (type: DeviceType) => DEVICE_TYPES.find((t) => t.value === type)?.label ?? type;

/** Suggests a location ID from its name ("Canselori Junction" -> "C"), skipping codes already taken. */
export function suggestCode(name: string, taken: string[]): string {
  const clean = name.toUpperCase().replace(/[^A-Z0-9 ]/g, '').trim();
  if (!clean) return '';
  const initials = clean.split(/ +/).map((word) => word[0]).join('').slice(0, 4);
  const squashed = clean.replace(/ /g, '');
  const options = [clean[0], initials, squashed.slice(0, 2), squashed.slice(0, 3), squashed.slice(0, 4)];
  return options.find((code) => !taken.includes(code)) ?? '';
}

export const NOTICE_TYPES: { value: NoticeType; label: string }[] = [
  { value: 'closure', label: 'Road closure' },
  { value: 'accident', label: 'Accident' },
  { value: 'roadworks', label: 'Roadworks' },
  { value: 'event', label: 'Event' },
  { value: 'other', label: 'Notice' },
];

export const noticeLabel = (type: NoticeType) => NOTICE_TYPES.find((t) => t.value === type)?.label ?? type;

/** Travel advice in words, comparing now with the usual level. Empty when there is not enough history. */
export function travelAdvice(now: number | null, hours: Outlook['hours'], freeMax: number): string[] {
  const [current, ...next] = hours;
  if (!current || current.congestion === null) return [];
  const usual = current.congestion;
  const advice: string[] = [];
  if (now !== null) {
    const level = now >= usual + 15 ? 'Busier than usual' : now <= usual - 15 ? 'Quieter than usual' : 'About as usual';
    advice.push(`${level} for this hour (usually ${usual}%).`);
  } else {
    advice.push(`Usually ${usual}% at this hour.`);
  }
  const known = next.filter((h) => h.congestion !== null) as { hour: number; congestion: number }[];
  // No need to suggest waiting while the road is flowing freely
  if (known.length && (now ?? usual) > freeMax) {
    const best = known.reduce((a, b) => (b.congestion < a.congestion ? b : a));
    if (best.congestion <= (now ?? usual) - 10) {
      advice.push(`Usually quieter from ${hourLabel(best.hour)} (${best.congestion}%).`);
    }
  }
  return advice;
}
