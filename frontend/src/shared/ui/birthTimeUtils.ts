/**
 * Utilities and options for deterministic birth time selection and formatting.
 * Matches Jester design system and ISO time requirements.
 */

export interface TimeParts {
  hour: string;
  minute: string;
}

export interface TimePeriod {
  id: string;
  label: string;
  time: string;
  range: string;
  icon: string;
}

/**
 * Standard Georgian day periods for approximate birth time selection.
 */
export const TIME_PERIODS: TimePeriod[] = [
  {
    id: "dawn",
    label: "გამთენია",
    time: "04:00",
    range: "02:00 – 06:00",
    icon: "🌌",
  },
  {
    id: "morning",
    label: "დილა",
    time: "09:00",
    range: "06:00 – 12:00",
    icon: "☀️",
  },
  {
    id: "afternoon",
    label: "შუადღე",
    time: "14:00",
    range: "12:00 – 17:00",
    icon: "🌞",
  },
  {
    id: "evening",
    label: "საღამო",
    time: "19:00",
    range: "17:00 – 22:00",
    icon: "🌇",
  },
  {
    id: "night",
    label: "ღამე",
    time: "23:00",
    range: "22:00 – 02:00",
    icon: "🌙",
  },
];

/**
 * 24-hour options list with Georgian period annotations.
 */
export const HOURS_OPTIONS = Array.from({ length: 24 }, (_, i) => {
  const hStr = String(i).padStart(2, "0");
  let hint = "";
  if (i === 0) hint = " (შუაღამე)";
  else if (i >= 2 && i < 6) hint = " (გამთენია)";
  else if (i >= 6 && i < 12) hint = " (დილა)";
  else if (i === 12) hint = " (შუადღე)";
  else if (i > 12 && i < 17) hint = " (დღე)";
  else if (i >= 17 && i < 22) hint = " (საღამო)";
  else if (i >= 22) hint = " (ღამე)";

  return {
    value: hStr,
    label: `${hStr}:00${hint}`,
    shortLabel: hStr,
  };
});

/**
 * 60-minute options list (00..59).
 */
export const MINUTES_OPTIONS = Array.from({ length: 60 }, (_, i) => {
  const mStr = String(i).padStart(2, "0");
  return {
    value: mStr,
    label: mStr,
  };
});

/**
 * Common round minute presets for quick selection.
 */
export const QUICK_MINUTE_PRESETS = ["00", "15", "30", "45"];

/**
 * Safely parse an ISO time string ("HH:MM" or "HH:MM:SS") into individual parts.
 */
export function parseIsoTime(timeStr?: string | null): TimeParts {
  if (!timeStr || typeof timeStr !== "string") {
    return { hour: "", minute: "" };
  }

  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) {
    return { hour: "", minute: "" };
  }

  const rawHour = parseInt(match[1], 10);
  const rawMinute = parseInt(match[2], 10);

  if (rawHour < 0 || rawHour > 23 || rawMinute < 0 || rawMinute > 59) {
    return { hour: "", minute: "" };
  }

  return {
    hour: String(rawHour).padStart(2, "0"),
    minute: String(rawMinute).padStart(2, "0"),
  };
}

/**
 * Format hour and minute into "HH:MM" or empty string if incomplete.
 */
export function formatIsoTime(hour: string, minute: string): string {
  if (!hour || !minute) return "";
  const hNum = parseInt(hour, 10);
  const mNum = parseInt(minute, 10);

  if (
    Number.isNaN(hNum) ||
    Number.isNaN(mNum) ||
    hNum < 0 ||
    hNum > 23 ||
    mNum < 0 ||
    mNum > 59
  ) {
    return "";
  }

  return `${String(hNum).padStart(2, "0")}:${String(mNum).padStart(2, "0")}`;
}

/**
 * Determines which day period matching a given time string (if any).
 */
export function matchTimePeriod(timeStr: string): string | null {
  const { hour } = parseIsoTime(timeStr);
  if (!hour) return null;
  const h = parseInt(hour, 10);

  if (h >= 2 && h < 6) return "dawn";
  if (h >= 6 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 22) return "evening";
  return "night";
}
