export interface DateRangeInput {
  fromDate: string;
  toDate: string;
}

export function getDefaultDateRange(today = new Date()): DateRangeInput {
  const format = (date: Date): string =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  // 02.01.2027 last 30 days (was: from the 1st of this month - at the start of a month, e.g. 02.01, the lists
  // showed almost nothing)
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30);
  return {
    fromDate: format(from),
    toDate: format(today)
  };
}

export const monthToDateInputRange = getDefaultDateRange;
