import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettings,
  Project,
  ResourceLink,
  Task,
  TimeLog,
  TimePlan,
} from '../types/models';

export class TaskLogDatabase extends Dexie {
  projects!: EntityTable<Project, 'id'>;
  tasks!: EntityTable<Task, 'id'>;
  timePlans!: EntityTable<TimePlan, 'id'>;
  timeLogs!: EntityTable<TimeLog, 'id'>;
  links!: EntityTable<ResourceLink, 'id'>;
  settings!: EntityTable<AppSettings, 'id'>;

  constructor() {
    super('tasklog_db');

    this.version(1).stores({
      projects: 'id, type, archived, createdAt',
      tasks: 'id, projectId, priority, status, dueDate, createdAt',
      timePlans: 'id, taskId, planDate, createdAt',
      timeLogs: 'id, taskId, workDate, planId, createdAt',
      links: 'id, [ownerType+ownerId], ownerId, createdAt',
      settings: 'id',
    });

    this.version(2).stores({
      projects: 'id, type, archived, createdAt',
      tasks: 'id, projectId, priority, status, dueDate, createdAt',
      timePlans: 'id, taskId, planDate, seriesId, createdAt',
      timeLogs: 'id, taskId, workDate, planId, createdAt',
      links: 'id, [ownerType+ownerId], ownerId, createdAt',
      settings: 'id',
    });
  }
}

export const db = new TaskLogDatabase();
