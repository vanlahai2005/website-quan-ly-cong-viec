import { AlertTriangle, CheckCircle2, Circle, Clock, Repeat } from 'lucide-react';
import { PRIORITY_CONFIG, STATUS_LABELS } from '../constants/priority';
import type { Project, Task, TaskStatus } from '../types/models';
import { formatRecurrenceLabel } from '../utils/recurrence';
import {
  formatDisplayDateTime,
  formatHours,
  isTaskOverdue,
} from '../utils/tasklog';
import { CountdownBadge } from './CountdownBadge';

interface TaskCardProps {
  task: Task;
  project?: Project;
  loggedHours: number;
  selected: boolean;
  onSelect: (taskId: string) => void;
  onToggleStatus: (task: Task, nextStatus: TaskStatus) => void;
}

export function TaskCard({
  task,
  project,
  loggedHours,
  selected,
  onSelect,
  onToggleStatus,
}: TaskCardProps) {
  const priority = PRIORITY_CONFIG[task.priority];
  const overdue = isTaskOverdue(task);
  const isDone = task.status === 'DONE';

  const handleQuickToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextStatus: TaskStatus = isDone ? 'TODO' : 'DONE';
    onToggleStatus(task, nextStatus);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(task.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(task.id);
        }
      }}
      className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 ${
        selected
          ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-900/40'
          : overdue
            ? 'border-red-300 dark:border-red-900/60 bg-red-50/30 dark:bg-red-950/25 hover:border-red-400'
            : 'border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-900/85 hover:border-slate-300 dark:hover:border-blue-400/50'
      }`}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={handleQuickToggle}
          title={isDone ? 'Đánh dấu chưa làm' : 'Đánh dấu hoàn thành'}
          aria-label={isDone ? 'Đánh dấu chưa làm' : 'Đánh dấu hoàn thành'}
          className="mt-0.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0 cursor-pointer"
        >
          {isDone ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          ) : (
            <Circle className="w-5 h-5" />
          )}
        </button>

        <div className="min-w-0 flex-1 space-y-1">
          <div
            className={`font-medium break-words [overflow-wrap:anywhere] ${
              isDone
                ? 'line-through text-slate-400 dark:text-slate-500'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {task.title}
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            {project && (
              <span className="inline-flex items-center gap-1 min-w-0 max-w-full">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: project.color }}
                />
                <span className="truncate">{project.name}</span>
              </span>
            )}
            {task.dueDate && (
              <span
                className={`inline-flex items-center gap-1 whitespace-nowrap ${
                  overdue ? 'text-red-600 dark:text-red-400 font-medium' : ''
                }`}
              >
                {overdue && <AlertTriangle className="w-3 h-3 shrink-0" />}
                Hạn: {formatDisplayDateTime(task.dueDate, task.dueTime)}
              </span>
            )}
            <CountdownBadge task={task} />
            {(loggedHours > 0 || task.estimateHours) && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Clock className="w-3 h-3" />
                {formatHours(loggedHours)}
                {task.estimateHours ? ` / ${formatHours(task.estimateHours)}` : ''}
              </span>
            )}
            {formatRecurrenceLabel(task.recurrence) && (
              <span className="inline-flex items-center gap-1 text-purple-600 dark:text-purple-400 whitespace-nowrap">
                <Repeat className="w-3 h-3" />
                {formatRecurrenceLabel(task.recurrence)}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
        <span
          className={`px-2 py-0.5 rounded-md text-xs font-medium whitespace-nowrap ${priority.badgeClass}`}
        >
          {priority.label}
        </span>
        <span className="px-2 py-0.5 rounded-md text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 whitespace-nowrap">
          {STATUS_LABELS[task.status]}
        </span>
      </div>
    </div>
  );
}
