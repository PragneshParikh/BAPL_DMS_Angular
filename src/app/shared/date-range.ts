export interface DateRangeInput {
  fromDate: string;
  toDate: string;
}

export function getDefaultDateRange(today = new Date()): DateRangeInput {
  const format = (date: Date): string =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  return {
    fromDate: format(new Date(today.getFullYear(), today.getMonth(), 1)),
    toDate: format(today)
  };
}

export const monthToDateInputRange = getDefaultDateRange;
