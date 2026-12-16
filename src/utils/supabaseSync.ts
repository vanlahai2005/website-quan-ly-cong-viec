import { db } from '../db/database';
import { supabase } from '../lib/supabase';
import type {
  Project,
  RecurrenceRule,
  ResourceLink,
  Task,
  TimeLog,
  TimePlan,
} from '../types/models';

export async function pushLocalToSupabase(userId: string): Promise<void> {
  if (!supabase) return;

  const [projects, tasks, timePlans, timeLogs, links] = await Promise.all([
    db.projects.toArray(),
    db.tasks.toArray(),
    db.timePlans.toArray(),
    db.timeLogs.toArray(),
    db.links.toArray(),
  ]);

  if (projects.length > 0) {
    const { error } = await supabase.from('projects').upsert(
      projects.map((p) => ({
        id: p.id,
        user_id: userId,
        name: p.name,
        type: p.type,
        color: p.color,
        description: p.description ?? null,
        archived: p.archived,
        created_at: p.createdAt,
      })),
    );
    if (error) throw error;
  }

  if (tasks.length > 0) {
    const { error } = await supabase.from('tasks').upsert(
      tasks.map((t) => ({
        id: t.id,
        user_id: userId,
        project_id: t.projectId,
        title: t.title,
        priority: t.priority,
        status: t.status,
        start_date: t.startDate ?? null,
        due_date: t.dueDate ?? null,
        due_time: t.dueTime ?? null,
        estimate_hours: t.estimateHours ?? null,
        note: t.note ?? null,
        recurrence: t.recurrence ?? null,
        recurrence_group_id: t.recurrenceGroupId ?? null,
        created_at: t.createdAt,
        updated_at: t.updatedAt,
      })),
    );
    if (error) throw error;
  }

  if (timePlans.length > 0) {
    const { error } = await supabase.from('time_plans').upsert(
      timePlans.map((p) => ({
        id: p.id,
        user_id: userId,
        task_id: p.taskId,
        plan_date: p.planDate,
        hours: p.hours,
        series_id: p.seriesId ?? null,
        created_at: p.createdAt,
      })),
    );
    if (error) throw error;
  }

  if (timeLogs.length > 0) {
    const { error } = await supabase.from('time_logs').upsert(
      timeLogs.map((l) => ({
        id: l.id,
        user_id: userId,
        task_id: l.taskId,
        work_date: l.workDate,
        hours: l.hours,
        note: l.note ?? null,
        plan_id: l.planId ?? null,
        created_at: l.createdAt,
      })),
    );
    if (error) throw error;
  }

  if (links.length > 0) {
    const { error } = await supabase.from('links').upsert(
      links.map((l) => ({
        id: l.id,
        user_id: userId,
        owner_type: l.ownerType,
        owner_id: l.ownerId,
        title: l.title,
        url: l.url,
        created_at: l.createdAt,
      })),
    );
    if (error) throw error;
  }

  // Xoá các bản ghi trên Supabase không còn tồn tại ở local
  const client = supabase;
  const pruneRemote = async (table: string, localIds: Set<string>) => {
    const { data, error } = await client.from(table).select('id');
    if (error || !data) return;
    const toDelete = data.map((r) => r.id as string).filter((id) => !localIds.has(id));
    if (toDelete.length > 0) {
      await client.from(table).delete().in('id', toDelete);
    }
  };

  await Promise.all([
    pruneRemote('links', new Set(links.map((x) => x.id))),
    pruneRemote('time_logs', new Set(timeLogs.map((x) => x.id))),
    pruneRemote('time_plans', new Set(timePlans.map((x) => x.id))),
    pruneRemote('tasks', new Set(tasks.map((x) => x.id))),
    pruneRemote('projects', new Set(projects.map((x) => x.id))),
  ]);
}

export async function pullSupabaseToLocal(): Promise<{ count: number }> {
  if (!supabase) return { count: 0 };

  const [pRes, tRes, tpRes, tlRes, lRes] = await Promise.all([
    supabase.from('projects').select('*'),
    supabase.from('tasks').select('*'),
    supabase.from('time_plans').select('*'),
    supabase.from('time_logs').select('*'),
    supabase.from('links').select('*'),
  ]);

  if (pRes.error) throw pRes.error;
  if (tRes.error) throw tRes.error;
  if (tpRes.error) throw tpRes.error;
  if (tlRes.error) throw tlRes.error;
  if (lRes.error) throw lRes.error;

  const projects: Project[] = (pRes.data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    type: r.type,
    color: r.color,
    description: r.description ?? undefined,
    archived: Boolean(r.archived),
    createdAt: r.created_at,
  }));

  const tasks: Task[] = (tRes.data ?? []).map((r) => ({
    id: r.id,
    projectId: r.project_id,
    title: r.title,
    priority: r.priority,
    status: r.status,
    startDate: r.start_date ?? undefined,
    dueDate: r.due_date ?? undefined,
    dueTime: r.due_time ?? undefined,
    estimateHours: r.estimate_hours ?? undefined,
    note: r.note ?? undefined,
    recurrence: (r.recurrence as RecurrenceRule | null) ?? undefined,
    recurrenceGroupId: r.recurrence_group_id ?? undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const timePlans: TimePlan[] = (tpRes.data ?? []).map((r) => ({
    id: r.id,
    taskId: r.task_id,
    planDate: r.plan_date,
    hours: r.hours,
    seriesId: r.series_id ?? undefined,
    createdAt: r.created_at,
  }));

  const timeLogs: TimeLog[] = (tlRes.data ?? []).map((r) => ({
    id: r.id,
    taskId: r.task_id,
    workDate: r.work_date,
    hours: r.hours,
    note: r.note ?? undefined,
    planId: r.plan_id ?? undefined,
    createdAt: r.created_at,
  }));

  const links: ResourceLink[] = (lRes.data ?? []).map((r) => ({
    id: r.id,
    ownerType: r.owner_type,
    ownerId: r.owner_id,
    title: r.title,
    url: r.url,
    createdAt: r.created_at,
  }));

  const totalRemote = projects.length + tasks.length;
  if (totalRemote === 0) {
    return { count: 0 };
  }

  await db.transaction(
    'rw',
    [db.projects, db.tasks, db.timePlans, db.timeLogs, db.links],
    async () => {
      await Promise.all([
        db.projects.clear(),
        db.tasks.clear(),
        db.timePlans.clear(),
        db.timeLogs.clear(),
        db.links.clear(),
      ]);
      if (projects.length) await db.projects.bulkAdd(projects);
      if (tasks.length) await db.tasks.bulkAdd(tasks);
      if (timePlans.length) await db.timePlans.bulkAdd(timePlans);
      if (timeLogs.length) await db.timeLogs.bulkAdd(timeLogs);
      if (links.length) await db.links.bulkAdd(links);
    },
  );

  return { count: totalRemote };
}

const LAST_USER_KEY = 'tasklog-last-user-id';

export async function clearLocalUserData(): Promise<void> {
  await db.transaction(
    'rw',
    [db.projects, db.tasks, db.timePlans, db.timeLogs, db.links],
    async () => {
      await Promise.all([
        db.projects.clear(),
        db.tasks.clear(),
        db.timePlans.clear(),
        db.timeLogs.clear(),
        db.links.clear(),
      ]);
    },
  );
}

export async function initialSyncOnSignIn(userId: string): Promise<void> {
  if (!supabase) return;
  const lastUserId = localStorage.getItem(LAST_USER_KEY);
  const switchedAccount = Boolean(lastUserId && lastUserId !== userId);
  if (switchedAccount) {
    await clearLocalUserData();
  }
  localStorage.setItem(LAST_USER_KEY, userId);

  const { count } = await pullSupabaseToLocal();
  if (count === 0 && !switchedAccount) {
    await pushLocalToSupabase(userId);
  }
}
