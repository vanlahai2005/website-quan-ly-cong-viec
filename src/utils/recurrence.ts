import { addDays, addMonths, format, getDay } from 'date-fns';
import { db } from '../db/database';
import type { RecurrenceRule, Task } from '../types/models';
import { getTodayStr, newId } from './tasklog';

export const WEEKDAY_OPTIONS: { value: number; short: string; full: string }[] = [
  { value: 1, short: 'T2', full: 'Thứ 2' },
  { value: 2, short: 'T3', full: 'Thứ 3' },
  { value: 3, short: 'T4', full: 'Thứ 4' },
  { value: 4, short: 'T5', full: 'Thứ 5' },
  { value: 5, short: 'T6', full: 'Thứ 6' },
  { value: 6, short: 'T7', full: 'Thứ 7' },
  { value: 0, short: 'CN', full: 'Chủ nhật' },
];

export function formatRecurrenceLabel(rule?: RecurrenceRule): string | null {
  if (!rule || rule.frequency === 'NONE') return null;
  if (rule.frequency === 'DAILY') return 'Hằng ngày';
  if (rule.frequency === 'MONTHLY') return 'Hằng tháng';
  if (rule.frequency === 'WEEKLY') {
    const days = rule.weekdays ?? [];
    if (days.length === 0) return 'Hằng tuần';
    const labels = WEEKDAY_OPTIONS.filter((w) => days.includes(w.value)).map(
      (w) => w.short,
    );
    return `Hằng tuần (${labels.join(', ')})`;
  }
  return null;
}

export function generateOccurrenceDates(
  anchorDateStr: string,
  rule: RecurrenceRule,
  maxDaysAhead = 90,
  maxCount = 60,
): string[] {
  if (rule.frequency === 'NONE') return [anchorDateStr];

  const anchor = new Date(`${anchorDateStr}T00:00:00`);
  const limitDate = rule.untilDate
    ? new Date(`${rule.untilDate}T00:00:00`)
    : addDays(anchor, maxDaysAhead);

  if (limitDate < anchor) return [];

  const dates: string[] = [];

  if (rule.frequency === 'DAILY') {
    let cur = anchor;
    while (cur <= limitDate && dates.length < maxCount) {
      dates.push(format(cur, 'yyyy-MM-dd'));
      cur = addDays(cur, 1);
    }
    return dates;
  }

  if (rule.frequency === 'MONTHLY') {
    let cur = anchor;
    let step = 0;
    while (cur <= limitDate && dates.length < maxCount) {
      dates.push(format(cur, 'yyyy-MM-dd'));
      step += 1;
      cur = addMonths(anchor, step);
    }
    return dates;
  }

  // WEEKLY
  const targetWeekdays =
    rule.weekdays && rule.weekdays.length > 0
      ? new Set(rule.weekdays)
      : new Set([getDay(anchor)]);

  let cur = anchor;
  while (cur <= limitDate && dates.length < maxCount) {
    if (targetWeekdays.has(getDay(cur))) {
      dates.push(format(cur, 'yyyy-MM-dd'));
    }
    cur = addDays(cur, 1);
  }
  return dates;
}

export async function extendContinuousRecurrences(): Promise<void> {
  const allTasks = await db.tasks.toArray();
  const todayStr = getTodayStr();
  const horizonStr = format(addDays(new Date(), 60), 'yyyy-MM-dd');
  const targetEndStr = format(addDays(new Date(), 90), 'yyyy-MM-dd');

  const groups = new Map<string, Task[]>();
  for (const t of allTasks) {
    if (
      t.recurrenceGroupId &&
      t.recurrence &&
      t.recurrence.frequency !== 'NONE' &&
      !t.recurrence.untilDate
    ) {
      const list = groups.get(t.recurrenceGroupId) ?? [];
      list.push(t);
      groups.set(t.recurrenceGroupId, list);
    }
  }

  const toAdd: Task[] = [];
  const now = new Date().toISOString();

  for (const [groupId, groupTasks] of groups.entries()) {
    const sorted = [...groupTasks].sort((a, b) =>
      (a.dueDate ?? '').localeCompare(b.dueDate ?? ''),
    );
    const latest = sorted[sorted.length - 1];
    if (!latest?.dueDate || latest.dueDate >= horizonStr) continue;

    const existingDates = new Set(groupTasks.map((t) => t.dueDate));
    const startFrom = format(
      addDays(new Date(`${latest.dueDate}T00:00:00`), 1),
      'yyyy-MM-dd',
    );
    const baseStart = startFrom < todayStr ? todayStr : startFrom;
    const rule = latest.recurrence!;
    const dates = generateOccurrenceDates(baseStart, {
      ...rule,
      untilDate: targetEndStr,
    });

    for (const d of dates) {
      if (existingDates.has(d)) continue;
      toAdd.push({
        ...latest,
        id: newId('task'),
        status: 'TODO',
        dueDate: d,
        startDate: latest.startDate ? d : undefined,
        recurrenceGroupId: groupId,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  if (toAdd.length > 0) {
    await db.tasks.bulkAdd(toAdd);
  }
}
