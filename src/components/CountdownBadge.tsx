import { Timer } from 'lucide-react';
import type { Task } from '../types/models';
import { formatCountdown, getTaskDeadlineDate, useNow } from '../utils/countdown';

interface CountdownBadgeProps {
  task: Task;
}

export function CountdownBadge({ task }: CountdownBadgeProps) {
  const now = useNow(1000);
  if (task.status === 'DONE') return null;

  const deadline = getTaskDeadlineDate(task);
  if (!deadline) return null;

  const { overdue, text } = formatCountdown(deadline, now);

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-medium ${
        overdue
          ? 'bg-red-500/15 text-red-600 dark:text-red-400'
          : 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
      }`}
    >
      <Timer className="w-3 h-3" />
      {text}
    </span>
  );
}
