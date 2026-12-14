export type Weekday = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";

/** One weekday. `open` and `close` ("HH:MM") are missing when the salon is closed that day. */
export interface OpeningDay {
  day: Weekday;
  open?: string;
  close?: string;
}

/** A display row, for example { label: "Montag–Freitag", text: "10:00–19:00 Uhr" }. */
export interface OpeningHoursEntry {
  label: string;
  text: string;
}
