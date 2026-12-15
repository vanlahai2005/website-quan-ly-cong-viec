import { format } from 'date-fns';
import { db } from '../db/database';
import type {
  AppSettings,
  Project,
  ResourceLink,
  Task,
  TimeLog,
  TimePlan,
} from '../types/models';

export interface TaskLogBackup {
  version: 1;
  exportedAt: string;
  data: {
    projects: Project[];
    tasks: Task[];
    timePlans: TimePlan[];
    timeLogs: TimeLog[];
    links: ResourceLink[];
    settings: AppSettings[];
  };
}

export async function exportBackupFile(): Promise<string> {
  const [projects, tasks, timePlans, timeLogs, links, settings] =
    await Promise.all([
      db.projects.toArray(),
      db.tasks.toArray(),
      db.timePlans.toArray(),
      db.timeLogs.toArray(),
      db.links.toArray(),
      db.settings.toArray(),
    ]);

  const now = new Date().toISOString();
  const payload: TaskLogBackup = {
    version: 1,
    exportedAt: now,
    data: {
      projects,
      tasks,
      timePlans,
      timeLogs,
      links,
      settings,
    },
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const filename = `tasklog-backup-${format(new Date(), 'yyyy-MM-dd')}.json`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);

  const currentSettings = await db.settings.get('app-settings');
  await db.settings.put({
    id: 'app-settings',
    theme: currentSettings?.theme ?? 'light',
    lastBackupAt: now,
  });

  return filename;
}

export async function importBackupFile(file: File): Promise<void> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<TaskLogBackup>;
  if (
    !parsed ||
    !parsed.data ||
    !Array.isArray(parsed.data.projects) ||
    !Array.isArray(parsed.data.tasks) ||
    !Array.isArray(parsed.data.timePlans) ||
    !Array.isArray(parsed.data.timeLogs) ||
    !Array.isArray(parsed.data.links)
  ) {
    throw new Error('File sao lưu không đúng định dạng TaskLog.');
  }

  const { projects, tasks, timePlans, timeLogs, links, settings } = parsed.data;

  await db.transaction(
    'rw',
    [db.projects, db.tasks, db.timePlans, db.timeLogs, db.links, db.settings],
    async () => {
      await Promise.all([
        db.projects.clear(),
        db.tasks.clear(),
        db.timePlans.clear(),
        db.timeLogs.clear(),
        db.links.clear(),
        db.settings.clear(),
      ]);
      if (projects.length) await db.projects.bulkAdd(projects);
      if (tasks.length) await db.tasks.bulkAdd(tasks);
      if (timePlans.length) await db.timePlans.bulkAdd(timePlans);
      if (timeLogs.length) await db.timeLogs.bulkAdd(timeLogs);
      if (links.length) await db.links.bulkAdd(links);
      if (Array.isArray(settings) && settings.length) {
        await db.settings.bulkAdd(settings);
      }
    },
  );
}
