export function toDateInputValue(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function daysUntil(date: string, today = toDateInputValue()): number {
  const target = Date.parse(`${date}T00:00:00`);
  const reference = Date.parse(`${today}T00:00:00`);
  return Math.ceil((target - reference) / 86_400_000);
}
