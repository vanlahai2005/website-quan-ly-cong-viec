import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import type { Project, Task, TimeLog, TimePlan } from '../types/models';
import { formatHours } from '../utils/tasklog';

type RangeMode = 'day' | 'week' | 'month';

interface StatsViewProps {
  projects: Project[];
  tasks: Task[];
  timeLogs: TimeLog[];
  timePlans: TimePlan[];
  onSelectTask: (taskId: string) => void;
}

export function StatsView({
  projects,
  tasks,
  timeLogs,
  timePlans,
  onSelectTask,
}: StatsViewProps) {
  const [rangeMode, setRangeMode] = useState<RangeMode>('week');
  const now = new Date();
  const todayStr = format(now, 'yyyy-MM-dd');

  let startStr = todayStr;
  let endStr = todayStr;
  if (rangeMode === 'week') {
    startStr = format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd');
    endStr = format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd');
  } else if (rangeMode === 'month') {
    startStr = format(startOfMonth(now), 'yyyy-MM-dd');
    endStr = format(endOfMonth(now), 'yyyy-MM-dd');
  }

  const periodLogs = timeLogs.filter(
    (l) => l.workDate >= startStr && l.workDate <= endStr,
  );
  const periodPlans = timePlans.filter(
    (p) => p.planDate >= startStr && p.planDate <= endStr,
  );

  const totalActual = periodLogs.reduce((s, l) => s + l.hours, 0);
  const totalPlanned = periodPlans.reduce((s, p) => s + p.hours, 0);

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  // Breakdown by project
  const projectHours = new Map<string, { actual: number; planned: number }>();
  for (const log of periodLogs) {
    const t = taskMap.get(log.taskId);
    if (!t) continue;
    const cur = projectHours.get(t.projectId) ?? { actual: 0, planned: 0 };
    cur.actual += log.hours;
    projectHours.set(t.projectId, cur);
  }
  for (const plan of periodPlans) {
    const t = taskMap.get(plan.taskId);
    if (!t) continue;
    const cur = projectHours.get(t.projectId) ?? { actual: 0, planned: 0 };
    cur.planned += plan.hours;
    projectHours.set(t.projectId, cur);
  }

  const maxProjectHours = Math.max(
    1,
    ...[...projectHours.values()].map((v) => Math.max(v.actual, v.planned)),
  );

  // Daily bars for week/month
  const daysInRange = eachDayOfInterval({
    start: new Date(`${startStr}T00:00:00`),
    end: new Date(`${endStr}T00:00:00`),
  });
  const dailyData = daysInRange.map((d) => {
    const dStr = format(d, 'yyyy-MM-dd');
    const actual = periodLogs
      .filter((l) => l.workDate === dStr)
      .reduce((s, l) => s + l.hours, 0);
    const planned = periodPlans
      .filter((p) => p.planDate === dStr)
      .reduce((s, p) => s + p.hours, 0);
    return {
      date: dStr,
      label: rangeMode === 'month' ? format(d, 'dd') : format(d, 'dd/MM'),
      actual,
      planned,
    };
  });
  const maxDayHours = Math.max(
    1,
    ...dailyData.map((d) => Math.max(d.actual, d.planned)),
  );

  // Estimate vs Actual by task (all time)
  const allLoggedByTask = new Map<string, number>();
  for (const l of timeLogs) {
    allLoggedByTask.set(l.taskId, (allLoggedByTask.get(l.taskId) ?? 0) + l.hours);
  }
  const trackedTasks = tasks
    .filter((t) => (t.estimateHours ?? 0) > 0 || (allLoggedByTask.get(t.id) ?? 0) > 0)
    .map((t) => {
      const actual = allLoggedByTask.get(t.id) ?? 0;
      const estimate = t.estimateHours ?? 0;
      const over = estimate > 0 && actual > estimate;
      return { task: t, actual, estimate, over };
    })
    .sort((a, b) => Number(b.over) - Number(a.over) || b.actual - a.actual);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Thống kê thời gian
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Khoảng thời gian: {startStr} → {endStr}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
          {(
            [
              ['day', 'Hôm nay'],
              ['week', 'Tuần này'],
              ['month', 'Tháng này'],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setRangeMode(mode)}
              className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                rangeMode === mode
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Tổng giờ thực tế
          </div>
          <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
            {formatHours(totalActual)}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Tổng giờ kế hoạch
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {formatHours(totalPlanned)}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Tỷ lệ hoàn thành kế hoạch
          </div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
            {totalPlanned > 0
              ? `${Math.round((totalActual / totalPlanned) * 100)}%`
              : '—'}
          </div>
        </div>
      </div>

      <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Phân bổ giờ theo Dự án / Môn học
        </h2>
        {projectHours.size === 0 ? (
          <p className="text-xs text-slate-400">
            Chưa có dữ liệu kế hoạch hoặc nhật ký giờ trong khoảng thời gian này.
          </p>
        ) : (
          <div className="space-y-3">
            {[...projectHours.entries()].map(([projId, stats]) => {
              const proj = projectMap.get(projId);
              if (!proj) return null;
              const actualPct = (stats.actual / maxProjectHours) * 100;
              const planPct = (stats.planned / maxProjectHours) * 100;
              return (
                <div key={projId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: proj.color }}
                      />
                      {proj.name}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      Thực tế: <strong>{formatHours(stats.actual)}</strong> · Kế hoạch:{' '}
                      <strong>{formatHours(stats.planned)}</strong>
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${actualPct}%`,
                          backgroundColor: proj.color,
                        }}
                      />
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-slate-400/70 dark:bg-slate-500"
                        style={{ width: `${planPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Kế hoạch so với Thực tế theo ngày
          </h2>
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 dark:bg-slate-600" />
              Kế hoạch
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" />
              Thực tế
            </span>
          </div>
        </div>

        <div className="h-40 flex items-end gap-1.5 pt-4 overflow-x-auto">
          {dailyData.map((d) => (
            <div
              key={d.date}
              className="flex-1 min-w-6 flex flex-col items-center gap-1 h-full justify-end"
              title={`${d.date}: Kế hoạch ${formatHours(d.planned)}, Thực tế ${formatHours(d.actual)}`}
            >
              <div className="w-full flex items-end justify-center gap-0.5 h-28">
                <div
                  className="w-2.5 rounded-t bg-slate-300 dark:bg-slate-600 transition-all"
                  style={{ height: `${(d.planned / maxDayHours) * 100}%` }}
                />
                <div
                  className="w-2.5 rounded-t bg-blue-600 transition-all"
                  style={{ height: `${(d.actual / maxDayHours) * 100}%` }}
                />
              </div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                {d.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Ước lượng so với Thực tế theo task
        </h2>
        {trackedTasks.length === 0 ? (
          <p className="text-xs text-slate-400">Chưa có task nào có giờ ước lượng hoặc nhật ký giờ.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {trackedTasks.map(({ task, actual, estimate, over }) => (
              <div
                key={task.id}
                onClick={() => onSelectTask(task.id)}
                className="py-2.5 flex items-center justify-between gap-4 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded-lg"
              >
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                  {task.title}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {over && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-400 font-medium">
                      <AlertTriangle className="w-3 h-3" />
                      Vượt ước lượng
                    </span>
                  )}
                  <span className="text-slate-600 dark:text-slate-300">
                    <strong>{formatHours(actual)}</strong> / {formatHours(estimate)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
