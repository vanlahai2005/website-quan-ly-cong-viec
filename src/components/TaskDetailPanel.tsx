import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Edit3,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { addDays, format } from 'date-fns';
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
import { formatElapsed } from '../utils/countdown';
import { formatRecurrenceLabel } from '../utils/recurrence';
import {
  formatHours,
  isPlanUnfulfilled,
  isTaskOverdue,
} from '../utils/tasklog';
import { CountdownBadge } from './CountdownBadge';
import { LinkManager } from './LinkManager';
import {
  RecurringScopeModal,
  type RecurringScope,
} from './RecurringScopeModal';

interface TaskDetailPanelProps {
  task: Task | null;
  project?: Project;
  taskLinks: ResourceLink[];
  projectLinks: ResourceLink[];
  logs: TimeLog[];
  allLogs: TimeLog[];
  plans: TimePlan[];
  onClose: () => void;
  onEditTask: (task: Task) => void;
  onChangeStatus: (task: Task, nextStatus: TaskStatus) => void;
  onOpenLogModal: (taskId: string, options?: { workDate?: string; hours?: number; planId?: string; editingLog?: TimeLog }) => void;
  onOpenPlanModal: (taskId: string, options?: { editingPlan?: TimePlan }) => void;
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
}: TaskDetailPanelProps) {
  const [timerRunning, setTimerRunning] = useState(false);
  const [accumulatedSec, setAccumulatedSec] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [tickMs, setTickMs] = useState(() => Date.now());
  const [deleteScopeOpen, setDeleteScopeOpen] = useState(false);

  useEffect(() => {
    setTimerRunning(false);
    setAccumulatedSec(0);
    setStartedAtMs(null);
  }, [task?.id]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setTickMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const elapsedSec =
    accumulatedSec +
    (timerRunning && startedAtMs !== null
      ? Math.max(0, Math.floor((tickMs - startedAtMs) / 1000))
      : 0);

  if (!task) {
    return (
      <aside className="w-88 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 flex items-center justify-center text-center">
        <div className="text-sm text-slate-400 dark:text-slate-500">
          Chọn một task ở danh sách bên trái để xem chi tiết, link tài liệu, nhật ký giờ và kế hoạch giờ.
        </div>
      </aside>
    );
  }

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

  const handleDeleteTask = async () => {
    if (task.recurrenceGroupId) {
      setDeleteScopeOpen(true);
      return;
    }
    const ok = window.confirm(
      `Xoá task "${task.title}" cùng toàn bộ nhật ký giờ và kế hoạch của task này?`,
    );
    if (!ok) return;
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

    // FOLLOWING: xoá task này & các task sau, đồng thời chặn sinh tiếp cho các task trước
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

  const handleDeleteLog = async (logId: string) => {
    await db.timeLogs.delete(logId);
  };

  const handleDeletePlan = async (planId: string) => {
    await db.timePlans.delete(planId);
  };

  return (
    <aside className="w-88 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col h-full overflow-y-auto">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
        <div className="min-w-0">
          {project && (
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: project.color }}
              />
              <span className="truncate">{project.name}</span>
            </div>
          )}
          <h2 className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
            {task.title}
          </h2>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onEditTask(task)}
            title="Sửa task"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteTask()}
            title="Xoá task"
            className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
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
          {overdue && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-red-500/15 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-3 h-3" />
              Quá hạn
            </span>
          )}
          <CountdownBadge task={task} />
          {formatRecurrenceLabel(task.recurrence) && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs bg-purple-500/10 text-purple-700 dark:text-purple-300">
              <Repeat className="w-3 h-3" />
              {formatRecurrenceLabel(task.recurrence)}
            </span>
          )}
        </div>

        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Bấm giờ làm việc
            </span>
            <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
              {formatElapsed(elapsedSec)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {!timerRunning ? (
              <button
                type="button"
                onClick={() => {
                  const nowMs = Date.now();
                  setStartedAtMs(nowMs);
                  setTickMs(nowMs);
                  setTimerRunning(true);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {elapsedSec > 0 ? 'Tiếp tục' : 'Bắt đầu'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAccumulatedSec(elapsedSec);
                  setStartedAtMs(null);
                  setTimerRunning(false);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-medium hover:bg-amber-600 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                Tạm dừng
              </button>
            )}
            {elapsedSec > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const hours = Math.max(
                      0.02,
                      Math.round((elapsedSec / 3600) * 100) / 100,
                    );
                    setTimerRunning(false);
                    setAccumulatedSec(0);
                    setStartedAtMs(null);
                    onOpenLogModal(task.id, { hours });
                  }}
                  title="Lưu thời gian đã bấm vào nhật ký giờ"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                >
                  <Square className="w-3 h-3" />
                  Lưu
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setAccumulatedSec(0);
                    setStartedAtMs(null);
                  }}
                  title="Đặt lại đồng hồ"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
          {task.startDate && (
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5" />
              <span>Bắt đầu: {task.startDate}</span>
            </div>
          )}
          {task.dueDate && (
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5" />
              <span className={overdue ? 'text-red-500 font-medium' : ''}>
                Hạn chót: {task.dueDate}
              </span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5" />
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
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
            {task.note}
          </div>
        )}

        <section>
          <LinkManager
            ownerType="TASK"
            ownerId={task.id}
            links={taskLinks}
            titleLabel="Link của task"
          />
        </section>

        <section>
          <LinkManager
            ownerType="PROJECT"
            ownerId={task.projectId}
            links={projectLinks}
            titleLabel={`Link chung của ${project?.type === 'SUBJECT' ? 'môn học' : 'dự án'}`}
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
                  className="px-2.5 py-2 rounded-md bg-slate-50 dark:bg-slate-900 group flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-600 dark:text-slate-300 font-medium">
                        {log.workDate}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {formatHours(log.hours)}
                      </span>
                    </div>
                    {log.note && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {log.note}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenLogModal(task.id, { editingLog: log })
                      }
                      className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                      title="Sửa"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteLog(log.id)}
                      className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                      title="Xoá"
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
                const unfulfilled = isPlanUnfulfilled(plan, allLogs);
                return (
                  <li
                    key={plan.id}
                    className="px-2.5 py-2 rounded-md bg-slate-50 dark:bg-slate-900 group space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-600 dark:text-slate-300 font-medium">
                          {plan.planDate}
                        </span>
                        <span className="font-semibold text-blue-600 dark:text-blue-400">
                          {formatHours(plan.hours)}
                        </span>
                        {unfulfilled && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            Chưa thực hiện
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPlanModal(task.id, { editingPlan: plan })
                          }
                          className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                          title="Sửa / Dời ngày"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePlan(plan.id)}
                          className="p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                          title="Xoá"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenLogModal(task.id, {
                          workDate: plan.planDate,
                          hours: plan.hours,
                          planId: plan.id,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      {unfulfilled ? 'Ghi bù theo kế hoạch' : 'Đã làm theo kế hoạch'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <RecurringScopeModal
        open={deleteScopeOpen}
        mode="delete"
        taskTitle={task.title}
        onCancel={() => setDeleteScopeOpen(false)}
        onConfirm={(scope) => void handleConfirmDeleteRecurring(scope)}
      />
    </aside>
  );
}
