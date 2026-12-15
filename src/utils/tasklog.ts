import { format } from 'date-fns';
import { PRIORITY_CONFIG } from '../constants/priority';
import type { Task, TimeLog, TimePlan } from '../types/models';

export function getTodayStr(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function isTaskOverdue(task: Task, todayStr = getTodayStr()): boolean {
  return Boolean(task.dueDate && task.dueDate < todayStr && task.status !== 'DONE');
}

export function sortTasks(tasks: Task[], todayStr = getTodayStr()): Task[] {
  return [...tasks].sort((a, b) => {
    const aDone = a.status === 'DONE' ? 1 : 0;
    const bDone = b.status === 'DONE' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    const aOver = isTaskOverdue(a, todayStr) ? 0 : 1;
    const bOver = isTaskOverdue(b, todayStr) ? 0 : 1;
    if (aOver !== bOver) return aOver - bOver;

    const pa = PRIORITY_CONFIG[a.priority].order;
    const pb = PRIORITY_CONFIG[b.priority].order;
    if (pa !== pb) return pa - pb;

    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;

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
