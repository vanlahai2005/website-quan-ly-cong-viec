import { useEffect, useState } from 'react';
import type { Task } from '../types/models';

export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function getTaskDeadlineDate(task: Task): Date | null {
  if (!task.dueDate) return null;
  const timePart = task.dueTime && /^\d{2}:\d{2}$/.test(task.dueTime)
    ? task.dueTime
    : '23:59';
  return new Date(`${task.dueDate}T${timePart}:59`);
}

export function formatCountdown(
  target: Date,
  now: Date,
): { overdue: boolean; text: string } {
  const diffMs = target.getTime() - now.getTime();
  const overdue = diffMs < 0;
  const absSec = Math.floor(Math.abs(diffMs) / 1000);

  const days = Math.floor(absSec / 86400);
  const hours = Math.floor((absSec % 86400) / 3600);
  const mins = Math.floor((absSec % 3600) / 60);
  const secs = absSec % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  const hms = `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  const duration = days > 0 ? `${days} ngày ${hms}` : hms;

  return {
    overdue,
    text: overdue ? `Quá hạn ${duration}` : `Còn ${duration}`,
  };
}

export function formatElapsed(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}
