export interface TimeWindow {
  start: Date;
  end: Date;
}

/** Get the next N business days from a given date */
export function getNextBusinessDays(from: Date, count: number): Date[] {
  const days: Date[] = [];
  const current = new Date(from);
  current.setHours(0, 0, 0, 0);

  while (days.length < count) {
    current.setDate(current.getDate() + 1);
    const dow = current.getDay();
    if (dow !== 0 && dow !== 6) {
      days.push(new Date(current));
    }
  }
  return days;
}

/** Generate 1-hour business-hour slots for a given day (9am-5pm in given tz offset) */
export function generateBusinessHourSlots(day: Date, durationMinutes: number = 60): TimeWindow[] {
  const slots: TimeWindow[] = [];
  const start = new Date(day);
  start.setHours(9, 0, 0, 0);

  const endOfDay = new Date(day);
  endOfDay.setHours(17, 0, 0, 0);

  const current = new Date(start);
  while (current.getTime() + durationMinutes * 60000 <= endOfDay.getTime()) {
    slots.push({
      start: new Date(current),
      end: new Date(current.getTime() + durationMinutes * 60000),
    });
    current.setTime(current.getTime() + 30 * 60000); // 30-min increments
  }
  return slots;
}

/** Check if two time windows overlap */
export function overlaps(a: TimeWindow, b: TimeWindow): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Format a date for Slack display */
export function formatSlotForSlack(slot: TimeWindow): string {
  const dateStr = slot.start.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const startTime = slot.start.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  const endTime = slot.end.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${dateStr}, ${startTime} - ${endTime}`;
}
