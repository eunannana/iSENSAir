export const MALAYSIA_ZONE = "Asia/Kuala_Lumpur";

const malaysiaClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: MALAYSIA_ZONE,
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

export function parseTimestamp(timestamp: unknown): number {
  const value = typeof timestamp === "string" ? timestamp.trim() : "";
  if (!value) return 0;

  const legacy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(value);
  if (legacy) {
    const [, day, month, year, hour = "00", minute = "00", second = "00"] = legacy;
    return Date.parse(`${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}T${hour.padStart(2, "0")}:${minute}:${second}+08:00`) || 0;
  }

  const naiveIso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value);
  return Date.parse(naiveIso ? `${value}+08:00` : value) || 0;
}

function malaysiaParts(time: number) {
  return Object.fromEntries(malaysiaClock.formatToParts(time).map(({ type, value }) => [type, value]));
}

export function malaysiaDay(time = Date.now()): string {
  const { year, month, day } = malaysiaParts(time);
  return `${year}-${month}-${day}`;
}

export function formatDisplayDateTime(timestamp: string): string {
  if (!timestamp) return "-";
  const time = parseTimestamp(timestamp);
  if (!time) return timestamp;
  const { day, month, year, hour, minute, second } = malaysiaParts(time);
  return `${day}/${month}/${year}, ${hour}:${minute}:${second}`;
}

export function getHourBucketKey(timestamp: string): string {
  const time = parseTimestamp(timestamp);
  if (!time) return "";
  const { year, month, day, hour } = malaysiaParts(time);
  return `${year}-${month}-${day} ${hour}:00`;
}
