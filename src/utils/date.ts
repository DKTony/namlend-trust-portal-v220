/**
 * The one way the client portal writes a date: "11 Dec 2026". The month is always a word, so a
 * due date can never be read with day and month swapped, and the day is the Namibian one, so it
 * matches the schedule whatever the device's own time zone or language is.
 */
const DATE: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Africa/Windhoek',
};

const dateFormat = new Intl.DateTimeFormat('en-GB', DATE);
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  ...DATE,
  hour: '2-digit',
  minute: '2-digit',
});

type DateValue = number | string | Date | null | undefined;

function format(formatter: Intl.DateTimeFormat, value: DateValue, fallback: string): string {
  if (value === null || value === undefined || value === '') return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : formatter.format(date);
}

/** "11 Dec 2026", or `fallback` when there is no readable date. */
export const formatDate = (value: DateValue, fallback = 'N/A') =>
  format(dateFormat, value, fallback);

/** "11 Dec 2026, 13:05" in Namibian time, or `fallback` when there is no readable date. */
export const formatDateTime = (value: DateValue, fallback = 'N/A') =>
  format(dateTimeFormat, value, fallback);
