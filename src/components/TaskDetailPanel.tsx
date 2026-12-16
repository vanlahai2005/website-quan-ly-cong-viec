import { addDays, format } from 'date-fns';
import {
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Edit3,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PRIORITY_CONFIG, STATUS_LABELS } from '../constants/priority';
import { db } from '../db/database';
import type {
  Project,
  ResourceLink,
  Task,
  TaskStatus,
  TimeLog,
  TimePlan,
} from '../types/models';
import { formatRecurrenceLabel } from '../utils/recurrence';
import {
  formatDisplayDate,
  formatDisplayDateTime,
  formatHours,
  getTodayStr,
  isPlanUnfulfilled,
  isTaskOverdue,
  newId,
} from '../utils/tasklog';
import { ConfirmModal } from './ConfirmModal';
import { CountdownBadge } from './CountdownBadge';
import { LinkManager } from './LinkManager';
import {
  RecurringScopeModal,
  type RecurringScope,
} from './RecurringScopeModal';
import type { ToastState } from './Toast';

interface TaskDetailPanelProps {
  task: Task;
  project?: Project;
  taskLinks: ResourceLink[];
  projectLinks: ResourceLink[];
  logs: TimeLog[];
  allLogs: TimeLog[];
  plans: TimePlan[];
  onClose: () => void;
  onEditTask: (task: Task) => void;
  onChangeStatus: (task: Task, nextStatus: TaskStatus) => void;
  onOpenLogModal: (
    taskId: string,
    options?: {
      workDate?: string;
      hours?: number;
      planId?: string;
      editingLog?: TimeLog;
    },
  ) => void;
  onOpenPlanModal: (
    taskId: string,
    options?: { editingPlan?: TimePlan },
  ) => void;
  onNotify: (toast: Omit<ToastState, 'id'>) => void;
}

export function TaskDetailPanel({
  task,
  project,
  taskLinks,
  projectLinks,
  logs,
  allLogs,
  plans,
  onClose,
  onEditTask,
  onChangeStatus,
  onOpenLogModal,
  onOpenPlanModal,
  onNotify,
}: TaskDetailPanelProps) {
  const [quickHoursInput, setQuickHoursInput] = useState('');
  const [quickHoursError, setQuickHoursError] = useState('');
  const [deleteScopeOpen, setDeleteScopeOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [planToDeleteScope, setPlanToDeleteScope] = useState<TimePlan | null>(
    null,
  );

  useEffect(() => {
    setQuickHoursInput('');
    setQuickHoursError('');
    setDeleteScopeOpen(false);
    setDeleteConfirmOpen(false);
    setPlanToDeleteScope(null);
  }, [task.id]);

  const priority = PRIORITY_CONFIG[task.priority];
  const overdue = isTaskOverdue(task);
  const totalLogged = logs.reduce((sum, l) => sum + l.hours, 0);
  const overEstimate =
    task.estimateHours !== undefined &&
    task.estimateHours > 0 &&
    totalLogged > task.estimateHours;

  const sortedLogs = [...logs].sort((a, b) =>
    b.workDate.localeCompare(a.workDate),
  );
  const sortedPlans = [...plans].sort((a, b) =>
    a.planDate.localeCompare(b.planDate),
  );

  const deleteTasksByIds = async (taskIds: string[]) => {
    if (taskIds.length === 0) return;
    await db.transaction(
      'rw',
      [db.tasks, db.timeLogs, db.timePlans, db.links],
      async () => {
        await db.timeLogs.where('taskId').anyOf(taskIds).delete();
        await db.timePlans.where('taskId').anyOf(taskIds).delete();
        await db.links
          .where('ownerId')
          .anyOf(taskIds)
          .and((l) => l.ownerType === 'TASK')
          .delete();
        await db.tasks.bulkDelete(taskIds);
      },
    );
  };

  const handleDeleteTaskClick = () => {
    if (task.recurrenceGroupId) {
      setDeleteScopeOpen(true);
    } else {
      setDeleteConfirmOpen(true);
    }
  };

  const handleConfirmSingleDelete = async () => {
    setDeleteConfirmOpen(false);
    await deleteTasksByIds([task.id]);
    onClose();
  };

  const handleConfirmDeleteRecurring = async (scope: RecurringScope) => {
    setDeleteScopeOpen(false);
    if (scope === 'THIS' || !task.recurrenceGroupId) {
      await deleteTasksByIds([task.id]);
      onClose();
      return;
    }

    const groupTasks = await db.tasks
      .filter((t) => t.recurrenceGroupId === task.recurrenceGroupId)
      .toArray();

    if (scope === 'ALL') {
      await deleteTasksByIds(groupTasks.map((t) => t.id));
      onClose();
      return;
    }

    const toDelete = groupTasks.filter(
      (t) => (t.dueDate ?? '') >= (task.dueDate ?? ''),
    );
    const earlier = groupTasks.filter(
      (t) => (t.dueDate ?? '') < (task.dueDate ?? ''),
    );
    await deleteTasksByIds(toDelete.map((t) => t.id));

    if (earlier.length > 0 && task.dueDate) {
      const prevDay = format(
        addDays(new Date(`${task.dueDate}T00:00:00`), -1),
        'yyyy-MM-dd',
      );
      await Promise.all(
        earlier.map((t) =>
          t.recurrence
            ? db.tasks.update(t.id, {
                recurrence: { ...t.recurrence, untilDate: prevDay },
              })
            : Promise.resolve(),
        ),
      );
    }
    onClose();
  };

  const handleDeleteLog = async (log: TimeLog) => {
    await db.timeLogs.delete(log.id);
    onNotify({
      message: `Đã xoá nhật ký ${formatHours(log.hours)} (${formatDisplayDate(log.workDate)})`,
      onUndo: async () => {
        await db.timeLogs.put(log);
      },
    });
  };

  const handleDeletePlanClick = async (plan: TimePlan) => {
    if (plan.seriesId) {
      setPlanToDeleteScope(plan);
      return;
    }
    await db.timePlans.delete(plan.id);
    onNotify({
      message: `Đã xoá kế hoạch ${formatHours(plan.hours)} (${formatDisplayDate(plan.planDate)})`,
      onUndo: async () => {
        await db.timePlans.put(plan);
      },
    });
  };

  const handleConfirmDeletePlanSeries = async (scope: RecurringScope) => {
    const plan = planToDeleteScope;
    setPlanToDeleteScope(null);
    if (!plan) return;

    if (scope === 'THIS' || !plan.seriesId) {
      await db.timePlans.delete(plan.id);
      onNotify({
        message: `Đã xoá kế hoạch ngày ${formatDisplayDate(plan.planDate)}`,
        onUndo: async () => {
          await db.timePlans.put(plan);
        },
      });
      return;
    }

    const seriesPlans = await db.timePlans
      .filter((p) => p.seriesId === plan.seriesId)
      .toArray();
    const toDelete =
      scope === 'ALL'
        ? seriesPlans
        : seriesPlans.filter((p) => p.planDate >= plan.planDate);

    await db.timePlans.bulkDelete(toDelete.map((p) => p.id));
    onNotify({
      message: `Đã xoá ${toDelete.length} kế hoạch trong chuỗi`,
      onUndo: async () => {
        await db.timePlans.bulkPut(toDelete);
      },
    });
  };

  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-slate-900/40 xl:hidden"
        onClick={onClose}
      />
      <aside className="fixed inset-y-0 right-0 z-40 w-full max-w-sm shadow-2xl xl:static xl:w-88 xl:max-w-none xl:shadow-none shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col h-full overflow-y-auto overflow-x-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            {project && (
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: project.color }}
                />
                <span className="truncate">{project.name}</span>
              </div>
            )}
            <h2 className="font-semibold text-slate-900 dark:text-slate-100 leading-snug break-words [overflow-wrap:anywhere]">
              {task.title}
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onEditTask(task)}
              title="Sửa task"
              aria-label="Sửa task"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleDeleteTaskClick}
              title="Xoá task"
              aria-label="Xoá task"
              className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng panel chi tiết"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Đóng panel chi tiết"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded-md text-xs font-medium ${priority.badgeClass}`}
            >
              {priority.label}
            </span>
            <select
              aria-label="Trạng thái task"
              value={task.status}
              onChange={(e) =>
                onChangeStatus(task, e.target.value as TaskStatus)
              }
              className="px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              {(['TODO', 'DOING', 'DONE'] as TaskStatus[]).map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st]}
                </option>
              ))}
            </select>
            <CountdownBadge task={task} />
            {formatRecurrenceLabel(task.recurrence) && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs bg-purple-500/10 text-purple-700 dark:text-purple-300">
                <Repeat className="w-3 h-3" />
                {formatRecurrenceLabel(task.recurrence)}
              </span>
            )}
          </div>

          <form
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              const raw = quickHoursInput.trim().toLowerCase().replace(',', '.');
              if (!raw) {
                setQuickHoursError('Vui lòng nhập số giờ (vd: 1.5 hoặc 1h30).');
                return;
              }
              let hours = NaN;
              const hmMatch = raw.match(
                /^(\d+(?:\.\d+)?)\s*h\s*(\d+)?\s*[mp]?$/,
              );
              const mOnlyMatch = raw.match(/^(\d+(?:\.\d+)?)\s*[mp]$/);
              if (hmMatch) {
                hours =
                  Number(hmMatch[1]) +
                  (hmMatch[2] ? Number(hmMatch[2]) / 60 : 0);
              } else if (mOnlyMatch) {
                hours = Number(mOnlyMatch[1]) / 60;
              } else {
                hours = Number(raw);
              }

              if (Number.isNaN(hours) || hours <= 0) {
                setQuickHoursError(
                  'Thời gian phải lớn hơn 0 (vd: 1.5, 1h30, 45p).',
                );
                return;
              }

              const today = getTodayStr();
              const existingToday = allLogs
                .filter((l) => l.workDate === today)
                .reduce((s, l) => s + l.hours, 0);
              if (existingToday + hours > 24) {
                setQuickHoursError(
                  `Hôm nay đã ghi ${formatHours(existingToday)}. Tổng không vượt quá 24h.`,
                );
                return;
              }

              const rounded = Math.round(hours * 100) / 100;
              const now = new Date().toISOString();
              await db.timeLogs.add({
                id: newId('log'),
                taskId: task.id,
                workDate: today,
                hours: rounded,
                createdAt: now,
              });
              if (task.status === 'TODO') {
                await db.tasks.update(task.id, {
                  status: 'DOING',
                  updatedAt: now,
                });
              }
              setQuickHoursInput('');
              setQuickHoursError('');
            }}
            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-2"
          >
            <label
              htmlFor="quick-completed-hours"
              className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Thời gian đã hoàn thành
            </label>
            <div className="flex items-center gap-2">
              <input
                id="quick-completed-hours"
                type="text"
                value={quickHoursInput}
                onChange={(e) => {
                  setQuickHoursInput(e.target.value);
                  if (quickHoursError) setQuickHoursError('');
                }}
                placeholder="VD: 1.5 hoặc 1h30, 45p"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 shrink-0 cursor-pointer"
              >
                Lưu
              </button>
            </div>
            {quickHoursError && (
              <p className="text-[11px] text-red-500">{quickHoursError}</p>
            )}
          </form>

          <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
            {task.startDate && (
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>Bắt đầu: {formatDisplayDate(task.startDate)}</span>
              </div>
            )}
            {task.dueDate && (
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span className={overdue ? 'text-red-500 font-medium' : ''}>
                  Hạn chót: {formatDisplayDateTime(task.dueDate, task.dueTime)}
                </span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>
                Ước lượng: {formatHours(task.estimateHours ?? 0)} · Thực tế:{' '}
                <strong
                  className={
                    overEstimate
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }
                >
                  {formatHours(totalLogged)}
                </strong>
                {overEstimate && ' (vượt ước lượng)'}
              </span>
            </div>
          </div>

          {task.note && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {task.note}
            </div>
          )}

          <section>
            <LinkManager
              ownerType="TASK"
              ownerId={task.id}
              links={taskLinks}
              titleLabel="Link của task"
              onNotify={onNotify}
            />
          </section>

          <section>
            <LinkManager
              ownerType="PROJECT"
              ownerId={task.projectId}
              links={projectLinks}
              titleLabel={`Link chung của ${project?.type === 'SUBJECT' ? 'môn học' : 'dự án'}`}
              onNotify={onNotify}
            />
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Nhật ký giờ ({logs.length})
              </h3>
              <button
                type="button"
                onClick={() => onOpenLogModal(task.id)}
                className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Ghi giờ
              </button>
            </div>
            {sortedLogs.length === 0 ? (
              <p className="text-xs text-slate-400">Chưa ghi giờ nào.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {sortedLogs.map((log) => (
                  <li
                    key={log.id}
                    className="px-2.5 py-2 rounded-md bg-slate-50 dark:bg-slate-900 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-600 dark:text-slate-300 font-medium">
                          {formatDisplayDate(log.workDate)}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatHours(log.hours)}
                        </span>
                      </div>
                      {log.note && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-words [overflow-wrap:anywhere]">
                          {log.note}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenLogModal(task.id, { editingLog: log })
                        }
                        className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                        title="Sửa"
                        aria-label="Sửa nhật ký giờ"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteLog(log)}
                        className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                        title="Xoá"
                        aria-label="Xoá nhật ký giờ"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Kế hoạch giờ ({plans.length})
              </h3>
              {task.status !== 'DONE' && (
                <button
                  type="button"
                  onClick={() => onOpenPlanModal(task.id)}
                  className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Lên kế hoạch
                </button>
              )}
            </div>
            {sortedPlans.length === 0 ? (
              <p className="text-xs text-slate-400">Chưa có kế hoạch giờ.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {sortedPlans.map((plan) => {
                  const todayStr = getTodayStr();
                  const isFuture = plan.planDate > todayStr;
                  const isLogged = allLogs.some(
                    (l) =>
                      l.planId === plan.id ||
                      (l.taskId === plan.taskId && l.workDate === plan.planDate),
                  );
                  const unfulfilled = isPlanUnfulfilled(plan, allLogs, todayStr);
                  return (
                    <li
                      key={plan.id}
                      className="px-2.5 py-2 rounded-md bg-slate-50 dark:bg-slate-900 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="text-slate-600 dark:text-slate-300 font-medium">
                            {formatDisplayDate(plan.planDate)}
                          </span>
                          <span className="font-semibold text-blue-600 dark:text-blue-400">
                            {formatHours(plan.hours)}
                          </span>
                          {plan.seriesId && (
                            <Repeat className="w-3 h-3 text-purple-500" />
                          )}
                          {unfulfilled && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              Chưa thực hiện
                            </span>
                          )}
                          {!isFuture && isLogged && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              <Check className="w-3 h-3" />
                              Đã ghi giờ
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenPlanModal(task.id, { editingPlan: plan })
                            }
                            className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                            title="Sửa / Dời ngày"
                            aria-label="Sửa kế hoạch giờ"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePlanClick(plan)}
                            className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                            title="Xoá"
                            aria-label="Xoá kế hoạch giờ"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      {isFuture ? (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">
                          Kế hoạch sắp tới
                        </div>
                      ) : !isLogged ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenLogModal(task.id, {
                              workDate: plan.planDate,
                              hours: plan.hours,
                              planId: plan.id,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer"
                        >
                          <Clock className="w-3 h-3" />
                          {unfulfilled ? 'Ghi bù giờ' : 'Ghi giờ đã làm'}
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <ConfirmModal
          open={deleteConfirmOpen}
          title="Xoá task"
          message={`Bạn có chắc muốn xoá task "${task.title}" cùng toàn bộ nhật ký giờ và kế hoạch của task này?`}
          confirmLabel="Xoá task"
          danger
          onCancel={() => setDeleteConfirmOpen(false)}
          onConfirm={() => void handleConfirmSingleDelete()}
        />

        <RecurringScopeModal
          open={deleteScopeOpen}
          mode="delete"
          taskTitle={task.title}
          onCancel={() => setDeleteScopeOpen(false)}
          onConfirm={(scope) => void handleConfirmDeleteRecurring(scope)}
        />

        <RecurringScopeModal
          open={planToDeleteScope !== null}
          mode="delete"
          taskTitle={`Kế hoạch ${planToDeleteScope ? formatDisplayDate(planToDeleteScope.planDate) : ''}`}
          onCancel={() => setPlanToDeleteScope(null)}
          onConfirm={(scope) => void handleConfirmDeletePlanSeries(scope)}
        />
      </aside>
    </>
  );
}
