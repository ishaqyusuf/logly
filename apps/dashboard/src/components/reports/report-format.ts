import type { ReportCadence, ReportHealth } from "@logly/utils";

export const cadenceLabels: Record<ReportCadence, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

export const healthRank: Record<ReportHealth, number> = {
  stopped: 0,
  quiet: 1,
  idle: 2,
  collecting: 3,
};

export const healthLabels: Record<ReportHealth, string> = {
  collecting: "Collecting",
  quiet: "Quiet",
  stopped: "Stopped",
  idle: "Idle",
};

export const healthVariants: Record<
  ReportHealth,
  "success" | "warning" | "danger" | "muted"
> = {
  collecting: "success",
  quiet: "warning",
  stopped: "danger",
  idle: "muted",
};

export const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export function formatHour(hour: number) {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function formatDateTime(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone,
    timeZoneName: "short",
  }).format(new Date(value));
}
