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

export function getFirstOccurrenceDate(
  anchorDateStr: string,
  rule: RecurrenceRule,
): string | null {
  if (rule.frequency === 'NONE') return anchorDateStr;
  const anchor = new Date(`${anchorDateStr}T00:00:00`);
  const limitDate = rule.untilDate
    ? new Date(`${rule.untilDate}T00:00:00`)
    : null;
  if (limitDate && limitDate < anchor) return null;

  if (rule.frequency === 'DAILY' || rule.frequency === 'MONTHLY') {
    return anchorDateStr;
  }

  const targetWeekdays =
    rule.weekdays && rule.weekdays.length > 0
      ? new Set(rule.weekdays)
      : new Set([getDay(anchor)]);

  for (let i = 0; i < 7; i++) {
    const candidate = addDays(anchor, i);
    if (limitDate && candidate > limitDate) return null;
    if (targetWeekdays.has(getDay(candidate))) {
      return format(candidate, 'yyyy-MM-dd');
    }
  }
  return anchorDateStr;
}

export function getNextOccurrenceDate(
  currentDateStr: string,
  rule: RecurrenceRule,
): string | null {
  if (rule.frequency === 'NONE') return null;
  const current = new Date(`${currentDateStr}T00:00:00`);
  const limitDate = rule.untilDate
    ? new Date(`${rule.untilDate}T00:00:00`)
    : null;

  let next: Date | null = null;

  if (rule.frequency === 'DAILY') {
    next = addDays(current, 1);
  } else if (rule.frequency === 'MONTHLY') {
    next = addMonths(current, 1);
  } else {
    const targetWeekdays =
      rule.weekdays && rule.weekdays.length > 0
        ? new Set(rule.weekdays)
        : new Set([getDay(current)]);

    for (let i = 1; i <= 7; i++) {
      const candidate = addDays(current, i);
      if (targetWeekdays.has(getDay(candidate))) {
        next = candidate;
        break;
      }
    }
  }

  if (!next) return null;
  if (limitDate && next > limitDate) return null;
  return format(next, 'yyyy-MM-dd');
}

export async function spawnNextOccurrenceIfNeeded(task: Task): Promise<void> {
  if (
    !task.recurrence ||
    task.recurrence.frequency === 'NONE' ||
    !task.recurrenceGroupId
  ) {
    return;
  }

  const baseDate = task.dueDate || task.startDate || getTodayStr();
  const nextDate = getNextOccurrenceDate(baseDate, task.recurrence);
  if (!nextDate) return;

  // Tránh tạo trùng nếu kỳ tiếp theo đã tồn tại
  const existing = await db.tasks
    .filter(
      (t) =>
        t.recurrenceGroupId === task.recurrenceGroupId &&
        t.dueDate === nextDate,
    )
    .count();
  if (existing > 0) return;

  const now = new Date().toISOString();
  const nextId = newId('task');
  await db.tasks.add({
    ...task,
    id: nextId,
    status: 'TODO',
    startDate: task.startDate ? nextDate : undefined,
    dueDate: nextDate,
    createdAt: now,
    updatedAt: now,
  });

  // Chuyển các kế hoạch giờ của những ngày sau sang task kỳ tiếp theo
  const futurePlans = await db.timePlans
    .where('taskId')
    .equals(task.id)
    .and((p) => p.planDate > baseDate)
    .toArray();
  if (futurePlans.length > 0) {
    await Promise.all(
      futurePlans.map((p) => db.timePlans.update(p.id, { taskId: nextId })),
    );
  }
}

// Khi bỏ đánh dấu Hoàn thành (DONE -> TODO/DOING) trên task lặp, dọn kỳ sau chưa đụng tới và trả lại timePlans
export async function revertNextOccurrenceOnUncomplete(task: Task): Promise<void> {
  if (!task.recurrenceGroupId) return;

  const baseDate = task.dueDate || task.startDate || '';
  const candidates = await db.tasks
    .filter(
      (t) =>
        t.id !== task.id &&
        t.recurrenceGroupId === task.recurrenceGroupId &&
        t.status === 'TODO' &&
        (t.dueDate ?? '') > baseDate,
    )
    .toArray();

  for (const nextTask of candidates) {
    const [logsCount, linksCount] = await Promise.all([
      db.timeLogs.where('taskId').equals(nextTask.id).count(),
      db.links
        .where('[ownerType+ownerId]')
        .equals(['TASK', nextTask.id])
        .count(),
    ]);
    if (logsCount > 0 || linksCount > 0) continue;

    const plans = await db.timePlans
      .where('taskId')
      .equals(nextTask.id)
      .toArray();
    if (plans.length > 0) {
      await Promise.all(
        plans.map((p) => db.timePlans.update(p.id, { taskId: task.id })),
      );
    }
    await db.tasks.delete(nextTask.id);
  }
}

// Dọn các bản sao tương lai chưa làm (TODO) nếu trước đó từng sinh hàng loạt
export async function deduplicateFutureRecurringTasks(): Promise<void> {
  const allTasks = await db.tasks.toArray();
  const groups = new Map<string, Task[]>();

  for (const t of allTasks) {
    if (t.recurrenceGroupId && t.status === 'TODO') {
      const list = groups.get(t.recurrenceGroupId) ?? [];
      list.push(t);
      groups.set(t.recurrenceGroupId, list);
    }
  }

  const idsToDelete: string[] = [];
  for (const groupTasks of groups.values()) {
    if (groupTasks.length <= 1) continue;
    const sorted = [...groupTasks].sort((a, b) =>
      (a.dueDate ?? '').localeCompare(b.dueDate ?? ''),
    );
    // Giữ lại duy nhất task gần nhất (index 0), xoá các bản tương lai dư thừa
    for (let i = 1; i < sorted.length; i++) {
      idsToDelete.push(sorted[i].id);
    }
  }

  if (idsToDelete.length > 0) {
    await db.tasks.bulkDelete(idsToDelete);
  }
}
