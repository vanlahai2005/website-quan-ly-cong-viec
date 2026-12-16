import { addDays, format, subDays } from 'date-fns';
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  Flame,
  Plus,
} from 'lucide-react';
import { useState } from 'react';
import { PRIORITY_CONFIG } from '../constants/priority';
import type {
  Project,
  Task,
  TaskStatus,
  TimeLog,
  TimePlan,
} from '../types/models';
import {
  formatDisplayDate,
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
  onOpenPlanModal: (
    taskId?: string,
    options?: { editingPlan?: TimePlan },
  ) => void;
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
  const [deadlineWindowDays, setDeadlineWindowDays] = useState<3 | 7 | 14>(7);
  const [completedWindowDays, setCompletedWindowDays] = useState<3 | 7 | 14>(7);
  const [completedExpanded, setCompletedExpanded] = useState(true);

  const todayStr = getTodayStr();
  const todayDisplay = format(new Date(), 'dd/MM/yyyy');
  const deadlineLimitStr = format(
    addDays(new Date(), deadlineWindowDays),
    'yyyy-MM-dd',
  );
  const completedSinceStr = format(
    subDays(new Date(), completedWindowDays - 1),
    'yyyy-MM-dd',
  );

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const taskMap = new Map(tasks.map((t) => [t.id, t]));

  const loggedByTask = new Map<string, number>();
  const loggedTodayByTask = new Map<string, number>();
  for (const log of timeLogs) {
    loggedByTask.set(
      log.taskId,
      (loggedByTask.get(log.taskId) ?? 0) + log.hours,
    );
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

  // Gộp kế hoạch hôm nay theo từng task chưa hoàn thành, giữ đủ mọi TimePlan block của ngày
  const todayPlannedByTask = new Map<
    string,
    { task: Task; totalPlannedHours: number; plans: TimePlan[] }
  >();
  let totalPlannedHoursAll = 0;

  for (const plan of todayPlans) {
    const task = taskMap.get(plan.taskId);
    if (!task) continue;
    totalPlannedHoursAll += plan.hours;
    if (task.status === 'DONE') continue;
    const existing = todayPlannedByTask.get(task.id);
    if (existing) {
      existing.totalPlannedHours += plan.hours;
      existing.plans.push(plan);
    } else {
      todayPlannedByTask.set(task.id, {
        task,
        totalPlannedHours: plan.hours,
        plans: [plan],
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

  // Đồng bộ số giờ kế hoạch trên header với đúng danh sách task đang hiển thị
  const plannedHoursRemaining = todayPlanItems.reduce(
    (s, item) => s + item.totalPlannedHours,
    0,
  );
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
      return Boolean(
        t.dueDate && t.dueDate >= todayStr && t.dueDate <= deadlineLimitStr,
      );
    }),
    todayStr,
  );

  const highPriorityNoDueTasks = sortTasks(
    tasks.filter(
      (t) =>
        t.status !== 'DONE' &&
        !t.dueDate &&
        (t.priority === 'URGENT' || t.priority === 'HIGH'),
    ),
    todayStr,
  );

  const completedTasks = [...tasks]
    .filter((t) => {
      if (t.status !== 'DONE') return false;
      const dt = new Date(t.updatedAt);
      if (Number.isNaN(dt.getTime())) return false;
      return format(dt, 'yyyy-MM-dd') >= completedSinceStr;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-gradient-to-br from-blue-50/80 to-white dark:from-[#123c3c] dark:to-[#0f2b2b] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-400 mb-1">
            Nhịp độ hôm nay
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            Hôm nay — <span className="text-blue-600 dark:text-blue-400">{todayDisplay}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Kế hoạch:{' '}
              <strong className="text-slate-900 dark:text-white">
                {formatHours(plannedHoursRemaining)}
              </strong>
              {totalPlannedHoursAll > plannedHoursRemaining && (
                <span className="text-xs text-slate-400 ml-1">
                  (tổng cả ngày {formatHours(totalPlannedHoursAll)})
                </span>
              )}
            </span>
            <span>·</span>
            <span>
              Đã làm:{' '}
              <strong className="text-amber-600 dark:text-amber-400">
                {formatHours(loggedHoursToday)}
              </strong>
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNewTask}
            title="Phím tắt: N"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-500 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Task
          </button>
          <button
            type="button"
            onClick={() => onOpenLogModal()}
            title="Phím tắt: L"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-950/50 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            + Ghi giờ
          </button>
          <button
            type="button"
            onClick={() => onOpenPlanModal()}
            title="Phím tắt: P"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-950/50 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
            Không còn task kế hoạch nào cần làm hôm nay. Bấm{' '}
            <strong>+ Kế hoạch</strong> (phím P) để lên lịch.
          </div>
        ) : (
          <div className="space-y-2">
            {todayPlanItems.map(({ task, totalPlannedHours, plans }) => {
              const proj = projectMap.get(task.projectId);
              const priority = PRIORITY_CONFIG[task.priority];
              const doneToday = loggedTodayByTask.get(task.id) ?? 0;
              const isMultiPlan = plans.length > 1;
              return (
                <div
                  key={task.id}
                  onClick={() => onSelectTask(task.id)}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-900/85 hover:border-blue-400/60 dark:hover:border-blue-400/60 cursor-pointer space-y-2.5 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-slate-900 dark:text-slate-100 break-words [overflow-wrap:anywhere]">
                          {task.title}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] font-medium shrink-0 whitespace-nowrap ${priority.badgeClass}`}
                        >
                          {priority.label}
                        </span>
                        <CountdownBadge task={task} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {proj && (
                          <span className="inline-flex items-center gap-1 min-w-0 max-w-full">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: proj.color }}
                            />
                            <span className="truncate">{proj.name}</span>
                          </span>
                        )}
                        <span className="whitespace-nowrap">
                          · Kế hoạch:{' '}
                          <strong>{formatHours(totalPlannedHours)}</strong> · Đã
                          làm hôm nay:{' '}
                          <strong className="text-blue-600 dark:text-blue-400">
                            {formatHours(doneToday)}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {!isMultiPlan && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenPlanModal(task.id, { editingPlan: plans[0] });
                          }}
                          title="Sửa kế hoạch giờ"
                          aria-label="Sửa kế hoạch giờ"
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
                              hours: plans[0].hours,
                              planId: plans[0].id,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 text-xs font-medium hover:bg-emerald-600/20 cursor-pointer whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Đã làm theo kế hoạch
                        </button>
                      </div>
                    )}
                  </div>

                  {isMultiPlan && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                      {plans.map((plan, idx) => (
                        <div
                          key={plan.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 text-xs"
                        >
                          <span className="text-slate-600 dark:text-slate-300">
                            Phiên {idx + 1}:{' '}
                            <strong className="text-blue-600 dark:text-blue-400">
                              {formatHours(plan.hours)}
                            </strong>
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenPlanModal(task.id, { editingPlan: plan });
                              }}
                              title={`Sửa phiên ${idx + 1}`}
                              aria-label={`Sửa phiên ${idx + 1}`}
                              className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-blue-600 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenLogModal(task.id, {
                                  workDate: todayStr,
                                  hours: plan.hours,
                                  planId: plan.id,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 text-[11px] font-medium hover:bg-emerald-600/20 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              Đã làm
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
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
                  className="p-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 text-xs">
                    <div className="font-medium text-sm text-slate-900 dark:text-slate-100 break-words [overflow-wrap:anywhere]">
                      {task.title}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Ngày {formatDisplayDate(plan.planDate)} · Dự định{' '}
                      {formatHours(plan.hours)}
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-orange-500" />
            Deadline gần nhất ({upcomingDeadlineTasks.length})
          </h2>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
            {([3, 7, 14] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setDeadlineWindowDays(days)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer ${
                  deadlineWindowDays === days
                    ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {days} ngày
              </button>
            ))}
          </div>
        </div>
        {upcomingDeadlineTasks.length === 0 ? (
          <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Không có task nào có hạn chót trong {deadlineWindowDays} ngày tới.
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

      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCompletedExpanded((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 cursor-pointer"
          >
            {completedExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
            <CheckCircle2 className="w-4 h-4" />
            <span>Những task đã làm ({completedTasks.length})</span>
          </button>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
            {([3, 7, 14] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setCompletedWindowDays(days)}
                className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer ${
                  completedWindowDays === days
                    ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {days} ngày
              </button>
            ))}
          </div>
        </div>

        {completedExpanded &&
          (completedTasks.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              Không có task nào hoàn thành trong {completedWindowDays} ngày gần đây.
            </div>
          ) : (
            <div className="space-y-2">
              {completedTasks.map((task) => (
                <div key={task.id} className="space-y-1">
                  <TaskCard
                    task={task}
                    project={projectMap.get(task.projectId)}
                    loggedHours={loggedByTask.get(task.id) ?? 0}
                    selected={task.id === selectedTaskId}
                    onSelect={onSelectTask}
                    onToggleStatus={onToggleTaskStatus}
                  />
                  <div className="text-[11px] text-slate-400 dark:text-slate-500 pl-3">
                    Hoàn thành lúc:{' '}
                    {Number.isNaN(new Date(task.updatedAt).getTime())
                      ? '—'
                      : format(new Date(task.updatedAt), 'dd/MM/yyyy HH:mm')}
                  </div>
                </div>
              ))}
            </div>
          ))}
      </section>

      {highPriorityNoDueTasks.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Ưu tiên Khẩn cấp / Cao chưa đặt hạn ({highPriorityNoDueTasks.length})
          </h2>
          <div className="space-y-2">
            {highPriorityNoDueTasks.map((task) => (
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
    </div>
  );
}
