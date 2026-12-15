import { format } from 'date-fns';
import { PRIORITY_CONFIG } from '../constants/priority';
import type { Task, TimeLog, TimePlan } from '../types/models';

export function getTodayStr(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function formatDisplayDate(dateStr?: string): string {
  if (!dateStr) return '';
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return dateStr;
}

export function formatDisplayDateTime(
  dateStr?: string,
  timeStr?: string,
): string {
  const d = formatDisplayDate(dateStr);
  if (!d) return '';
  return timeStr ? `${d} ${timeStr}` : d;
}

export function isTaskOverdue(task: Task, todayStr = getTodayStr()): boolean {
  return Boolean(task.dueDate && task.dueDate < todayStr && task.status !== 'DONE');
}

export function getDeadlineSortKey(task: Task): string | null {
  if (!task.dueDate) return null;
  const timePart =
    task.dueTime && /^\d{2}:\d{2}$/.test(task.dueTime) ? task.dueTime : '23:59';
  return `${task.dueDate}T${timePart}`;
}

export function sortTasks(tasks: Task[], _todayStr = getTodayStr()): Task[] {
  return [...tasks].sort((a, b) => {
    const aDone = a.status === 'DONE' ? 1 : 0;
    const bDone = b.status === 'DONE' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    const aDeadline = getDeadlineSortKey(a);
    const bDeadline = getDeadlineSortKey(b);
    if (aDeadline && bDeadline && aDeadline !== bDeadline) {
      return aDeadline.localeCompare(bDeadline);
    }
    if (aDeadline && !bDeadline) return -1;
    if (!aDeadline && bDeadline) return 1;

    const pa = PRIORITY_CONFIG[a.priority].order;
    const pb = PRIORITY_CONFIG[b.priority].order;
    if (pa !== pb) return pa - pb;

    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  return `${rounded}h`;
}

export function isPlanUnfulfilled(
  plan: TimePlan,
  logs: TimeLog[],
  todayStr = getTodayStr(),
): boolean {
  if (plan.planDate >= todayStr) return false;
  return !logs.some(
    (l) => l.taskId === plan.taskId && l.workDate === plan.planDate,
  );
}

export function newId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
