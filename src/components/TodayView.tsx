import { format } from 'date-fns';
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  Clock,
  Edit3,
  Flame,
  Plus,
} from 'lucide-react';
import { PRIORITY_CONFIG } from '../constants/priority';
import type {
  Project,
  Task,
  TaskStatus,
  TimeLog,
  TimePlan,
} from '../types/models';
import {
  formatHours,
  getDeadlineSortKey,
  getTodayStr,
  isPlanUnfulfilled,
  isTaskOverdue,
  sortTasks,
} from '../utils/tasklog';
import { CountdownBadge } from './CountdownBadge';
import { TaskCard } from './TaskCard';

interface TodayViewProps {
  projects: Project[];
  tasks: Task[];
  timePlans: TimePlan[];
  timeLogs: TimeLog[];
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  onToggleTaskStatus: (task: Task, nextStatus: TaskStatus) => void;
  onOpenNewTask: () => void;
  onOpenLogModal: (
    taskId?: string,
    options?: { workDate?: string; hours?: number; planId?: string },
  ) => void;
  onOpenPlanModal: (taskId?: string, options?: { editingPlan?: TimePlan }) => void;
}

export function TodayView({
  projects,
  tasks,
  timePlans,
  timeLogs,
  selectedTaskId,
  onSelectTask,
  onToggleTaskStatus,
  onOpenNewTask,
  onOpenLogModal,
  onOpenPlanModal,
}: TodayViewProps) {
  const todayStr = getTodayStr();
  const todayDisplay = format(new Date(), 'dd/MM/yyyy');

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const taskMap = new Map(tasks.map((t) => [t.id, t]));

  const loggedByTask = new Map<string, number>();
  const loggedTodayByTask = new Map<string, number>();
  for (const log of timeLogs) {
    loggedByTask.set(log.taskId, (loggedByTask.get(log.taskId) ?? 0) + log.hours);
    if (log.workDate === todayStr) {
      loggedTodayByTask.set(
        log.taskId,
        (loggedTodayByTask.get(log.taskId) ?? 0) + log.hours,
      );
    }
  }

  const todayPlans = timePlans.filter((p) => p.planDate === todayStr);
  const unfulfilledPlans = timePlans.filter((p) =>
    isPlanUnfulfilled(p, timeLogs, todayStr),
  );

  // Gộp kế hoạch hôm nay theo từng task chưa hoàn thành (hiển thị đúng số task cần làm)
  const todayPlannedByTask = new Map<
    string,
    { task: Task; totalPlannedHours: number; firstPlan: TimePlan }
  >();
  for (const plan of todayPlans) {
    const task = taskMap.get(plan.taskId);
    if (!task || task.status === 'DONE') continue;
    const existing = todayPlannedByTask.get(task.id);
    if (existing) {
      existing.totalPlannedHours += plan.hours;
    } else {
      todayPlannedByTask.set(task.id, {
        task,
        totalPlannedHours: plan.hours,
        firstPlan: plan,
      });
    }
  }

  const todayPlanItems = [...todayPlannedByTask.values()].sort((a, b) => {
    const da = getDeadlineSortKey(a.task);
    const dbKey = getDeadlineSortKey(b.task);
    if (da && dbKey && da !== dbKey) return da.localeCompare(dbKey);
    if (da && !dbKey) return -1;
    if (!da && dbKey) return 1;
    const pa = PRIORITY_CONFIG[a.task.priority].order;
    const pb = PRIORITY_CONFIG[b.task.priority].order;
    if (pa !== pb) return pa - pb;
    return a.task.createdAt.localeCompare(b.task.createdAt);
  });

  const plannedHoursToday = todayPlans.reduce((s, p) => s + p.hours, 0);
  const loggedHoursToday = timeLogs
    .filter((l) => l.workDate === todayStr)
    .reduce((s, l) => s + l.hours, 0);

  const overdueTasks = sortTasks(
    tasks.filter((t) => isTaskOverdue(t, todayStr)),
    todayStr,
  );

  const upcomingDeadlineTasks = sortTasks(
    tasks.filter((t) => {
      if (t.status === 'DONE') return false;
      if (isTaskOverdue(t, todayStr)) return false;
      return Boolean(t.dueDate) || t.priority === 'URGENT' || t.priority === 'HIGH';
    }),
    todayStr,
  );

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Hôm nay — {todayDisplay}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Kế hoạch:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {formatHours(plannedHoursToday)}
            </strong>{' '}
            · Đã làm:{' '}
            <strong className="text-blue-600 dark:text-blue-400">
              {formatHours(loggedHoursToday)}
            </strong>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNewTask}
            title="Phím tắt: N"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Task
          </button>
          <button
            type="button"
            onClick={() => onOpenLogModal()}
            title="Phím tắt: L"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            + Ghi giờ
          </button>
          <button
            type="button"
            onClick={() => onOpenPlanModal()}
            title="Phím tắt: P"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            + Kế hoạch
          </button>
        </div>
      </div>

      {overdueTasks.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            Quá hạn ({overdueTasks.length})
          </h2>
          <div className="space-y-2">
            {overdueTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                project={projectMap.get(task.projectId)}
                loggedHours={loggedByTask.get(task.id) ?? 0}
                selected={task.id === selectedTaskId}
                onSelect={onSelectTask}
                onToggleStatus={onToggleTaskStatus}
              />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
          <CalendarCheck className="w-4 h-4" />
          Kế hoạch hôm nay ({todayPlanItems.length} task)
        </h2>
        {todayPlanItems.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Không còn task kế hoạch nào cần làm hôm nay. Bấm <strong>+ Kế hoạch</strong> (phím P) để lên lịch.
          </div>
        ) : (
          <div className="space-y-2">
            {todayPlanItems.map(({ task, totalPlannedHours, firstPlan }) => {
              const proj = projectMap.get(task.projectId);
              const priority = PRIORITY_CONFIG[task.priority];
              const doneToday = loggedTodayByTask.get(task.id) ?? 0;
              return (
                <div
                  key={task.id}
                  onClick={() => onSelectTask(task.id)}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-slate-700 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {task.title}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[11px] font-medium shrink-0 ${priority.badgeClass}`}
                      >
                        {priority.label}
                      </span>
                      <CountdownBadge task={task} />
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      {proj && (
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: proj.color }}
                          />
                          {proj.name}
                        </span>
                      )}
                      <span>
                        · Kế hoạch: <strong>{formatHours(totalPlannedHours)}</strong> · Đã làm hôm nay:{' '}
                        <strong className="text-blue-600 dark:text-blue-400">
                          {formatHours(doneToday)}
                        </strong>
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenPlanModal(task.id, { editingPlan: firstPlan });
                      }}
                      title="Sửa kế hoạch giờ"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenLogModal(task.id, {
                          workDate: todayStr,
                          hours: totalPlannedHours,
                          planId: firstPlan.id,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 text-xs font-medium hover:bg-emerald-600/20 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Đã làm theo kế hoạch
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {unfulfilledPlans.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
            <Clock className="w-4 h-4" />
            Kế hoạch ngày trước chưa thực hiện ({unfulfilledPlans.length})
          </h2>
          <div className="space-y-2">
            {unfulfilledPlans.map((plan) => {
              const task = taskMap.get(plan.taskId);
              if (!task) return null;
              return (
                <div
                  key={plan.id}
                  onClick={() => onSelectTask(task.id)}
                  className="p-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 text-xs">
                    <div className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate">
                      {task.title}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Ngày {plan.planDate} · Dự định {formatHours(plan.hours)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenLogModal(task.id, {
                          workDate: plan.planDate,
                          hours: plan.hours,
                          planId: plan.id,
                        });
                      }}
                      className="px-2.5 py-1 rounded-md text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
                    >
                      Ghi bù
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenPlanModal(task.id, { editingPlan: plan });
                      }}
                      className="px-2.5 py-1 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Dời ngày
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
          <Flame className="w-4 h-4 text-orange-500" />
          Deadline gần nhất ({upcomingDeadlineTasks.length})
        </h2>
        {upcomingDeadlineTasks.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Không có task nào sắp đến deadline.
          </div>
        ) : (
          <div className="space-y-2">
            {upcomingDeadlineTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                project={projectMap.get(task.projectId)}
                loggedHours={loggedByTask.get(task.id) ?? 0}
                selected={task.id === selectedTaskId}
                onSelect={onSelectTask}
                onToggleStatus={onToggleTaskStatus}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
