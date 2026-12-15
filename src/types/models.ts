export type ProjectType = 'PROJECT' | 'SUBJECT';

export type TaskPriority = 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';

export type TaskStatus = 'TODO' | 'DOING' | 'DONE';

export type LinkOwnerType = 'PROJECT' | 'TASK';

export type RecurrenceFrequency = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  weekdays?: number[]; // 0 (CN) .. 6 (T7)
  untilDate?: string; // YYYY-MM-DD, bỏ trống = lặp liên tục
}

export interface Project {
  id: string;
  name: string;
  type: ProjectType;
  color: string;
  description?: string;
  archived: boolean;
  createdAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  startDate?: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm (mặc định 23:59 nếu chỉ chọn ngày)
  estimateHours?: number;
  note?: string;
  recurrence?: RecurrenceRule;
  recurrenceGroupId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TimePlan {
  id: string;
  taskId: string;
  planDate: string; // YYYY-MM-DD
  hours: number;
  seriesId?: string;
  createdAt: string;
}

export interface TimeLog {
  id: string;
  taskId: string;
  workDate: string; // YYYY-MM-DD
  hours: number;
  note?: string;
  planId?: string;
  createdAt: string;
}

export interface ResourceLink {
  id: string;
  ownerType: LinkOwnerType;
  ownerId: string;
  title: string;
  url: string;
  createdAt: string;
}

export interface AppSettings {
  id: 'app-settings';
  theme: 'light' | 'dark';
  lastBackupAt?: string;
}
