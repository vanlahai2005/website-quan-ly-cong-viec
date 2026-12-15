import type { TaskPriority, TaskStatus } from '../types/models';

export const PRIORITY_CONFIG: Record<
  TaskPriority,
  { label: string; badgeClass: string; order: number }
> = {
  URGENT: {
    label: 'Khẩn cấp',
    badgeClass:
      'bg-red-700/15 text-red-700 dark:bg-red-500/20 dark:text-red-300 border border-red-700/20',
    order: 0,
  },
  HIGH: {
    label: 'Cao',
    badgeClass:
      'bg-orange-500/15 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300 border border-orange-500/20',
    order: 1,
  },
  MEDIUM: {
    label: 'Trung bình',
    badgeClass:
      'bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-500/20',
    order: 2,
  },
  LOW: {
    label: 'Thấp',
    badgeClass:
      'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border border-emerald-500/20',
    order: 3,
  },
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'Chưa làm',
  DOING: 'Đang làm',
  DONE: 'Hoàn thành',
};
