import {
  addWeeks,
  eachDayOfInterval,
  endOfWeek,
  format,
  startOfWeek,
} from 'date-fns';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
} from 'lucide-react';
import { useState } from 'react';
import { PRIORITY_CONFIG } from '../constants/priority';
import type { Project, Task, TimeLog, TimePlan } from '../types/models';
import { formatHours, getDeadlineSortKey, getTodayStr } from '../utils/tasklog';

const DAY_NAMES = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

interface WeekViewProps {
  projects: Project[];
  tasks: Task[];
  timePlans: TimePlan[];
  timeLogs: TimeLog[];
  onSelectTask: (taskId: string) => void;
  onOpenPlanModal: (
    taskId?: string,
    options?: { defaultPlanDate?: string; editingPlan?: TimePlan },
  ) => void;
  onOpenLogModal: (
    taskId?: string,
    options?: { workDate?: string; hours?: number; planId?: string },
  ) => void;
}

export function WeekView({
  projects,
  tasks,
  timePlans,
  timeLogs,
  onSelectTask,
  onOpenPlanModal,
  onOpenLogModal,
}: WeekViewProps) {
  const [weekOffset, setWeekOffset] = useState(0);
  const todayStr = getTodayStr();

  const baseDate = addWeeks(new Date(), weekOffset);
  const weekStart = startOfWeek(baseDate, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(baseDate, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: weekStart, end: weekEnd });

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const taskMap = new Map(tasks.map((t) => [t.id, t]));

  const weekStartStr = format(weekStart, 'yyyy-MM-dd');
  const weekEndStr = format(weekEnd, 'yyyy-MM-dd');

  const weekPlanned = timePlans
    .filter((p) => p.planDate >= weekStartStr && p.planDate <= weekEndStr)
    .reduce((s, p) => s + p.hours, 0);
  const weekLogged = timeLogs
    .filter((l) => l.workDate >= weekStartStr && l.workDate <= weekEndStr)
    .reduce((s, l) => s + l.hours, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Lịch tuần ({format(weekStart, 'dd/MM/yyyy')} –{' '}
            {format(weekEnd, 'dd/MM/yyyy')})
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Tổng tuần — Kế hoạch:{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {formatHours(weekPlanned)}
            </strong>{' '}
            · Đã làm:{' '}
            <strong className="text-blue-600 dark:text-blue-400">
              {formatHours(weekLogged)}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w - 1)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Tuần trước"
            aria-label="Tuần trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset(0)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Tuần này
          </button>
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w + 1)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Tuần sau"
            aria-label="Tuần sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              onOpenPlanModal(undefined, {
                defaultPlanDate:
                  weekOffset === 0
                    ? todayStr
                    : weekStartStr >= todayStr
                      ? weekStartStr
                      : todayStr,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Kế hoạch
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
        {days.map((day) => {
          const dateStr = format(day, 'yyyy-MM-dd');
          const isToday = dateStr === todayStr;
          const isPast = dateStr < todayStr;
          const dayPlans = timePlans
            .filter((p) => p.planDate === dateStr)
            .sort((a, b) => {
              const ta = taskMap.get(a.taskId);
              const tb = taskMap.get(b.taskId);
              const da = ta ? getDeadlineSortKey(ta) : null;
              const dbKey = tb ? getDeadlineSortKey(tb) : null;
              if (da && dbKey && da !== dbKey) return da.localeCompare(dbKey);
              if (da && !dbKey) return -1;
              if (!da && dbKey) return 1;
              const pa = ta ? PRIORITY_CONFIG[ta.priority].order : 99;
              const pb = tb ? PRIORITY_CONFIG[tb.priority].order : 99;
              return pa - pb;
            });
          const dayLogs = timeLogs.filter((l) => l.workDate === dateStr);
          const dayDueTasks = tasks.filter(
            (t) => t.dueDate === dateStr && t.status !== 'DONE',
          );

          const plannedSum = dayPlans.reduce((s, p) => s + p.hours, 0);
          const loggedSum = dayLogs.reduce((s, l) => s + l.hours, 0);

          return (
            <div
              key={dateStr}
              className={`rounded-xl border p-2.5 flex flex-col min-w-0 min-h-56 overflow-hidden ${
                isToday
                  ? 'border-blue-500 bg-blue-50/40 dark:bg-[#134242]'
                  : 'border-slate-200 dark:border-slate-700/70 bg-white dark:bg-slate-900/85'
              }`}
            >
              <div className="flex items-start justify-between gap-1 pb-2 border-b border-slate-100 dark:border-slate-800 min-w-0">
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-xs font-bold truncate ${
                      isToday
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {DAY_NAMES[day.getDay()]} · {format(day, 'dd/MM')}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                    KH {formatHours(plannedSum)} · TT {formatHours(loggedSum)}
                  </div>
                </div>
                {!isPast && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPlanModal(undefined, { defaultPlanDate: dateStr })
                    }
                    title={`Thêm kế hoạch cho ${format(day, 'dd/MM')}`}
                    aria-label={`Thêm kế hoạch cho ${format(day, 'dd/MM')}`}
                    className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex-1 pt-2 space-y-2 overflow-y-auto overflow-x-hidden min-w-0">
                {dayPlans.map((plan) => {
                  const task = taskMap.get(plan.taskId);
                  if (!task) return null;
                  const proj = projectMap.get(task.projectId);
                  return (
                    <div
                      key={plan.id}
                      onClick={() => onSelectTask(task.id)}
                      className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 cursor-pointer space-y-1 min-w-0"
                    >
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-100 line-clamp-2 break-words [overflow-wrap:anywhere]">
                        {task.title}
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500 min-w-0">
                        <span className="inline-flex items-center gap-1 min-w-0 truncate">
                          {proj && (
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: proj.color }}
                            />
                          )}
                          <span className="font-semibold text-blue-600 dark:text-blue-400">
                            {formatHours(plan.hours)}
                          </span>
                        </span>
                        {!isPast && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenPlanModal(task.id, { editingPlan: plan });
                              }}
                              title="Sửa kế hoạch"
                              aria-label="Sửa kế hoạch"
                              className="p-0.5 rounded text-slate-400 hover:text-blue-600 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            {isToday && (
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
                                title="Ghi giờ đã làm"
                                aria-label="Ghi giờ đã làm"
                                className="p-0.5 rounded text-blue-600 hover:bg-blue-500/15 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {dayDueTasks.map((task) => {
                  const pCfg = PRIORITY_CONFIG[task.priority];
                  return (
                    <div
                      key={`due-${task.id}`}
                      onClick={() => onSelectTask(task.id)}
                      className="px-2 py-1.5 rounded-md border border-dashed border-slate-200 dark:border-slate-700 hover:border-blue-400 cursor-pointer space-y-1 min-w-0"
                    >
                      <div className="text-[11px] font-medium text-slate-700 dark:text-slate-200 break-words [overflow-wrap:anywhere] line-clamp-2">
                        Hạn: {task.title}
                      </div>
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap ${pCfg.badgeClass}`}
                      >
                        {pCfg.label}
                      </span>
                    </div>
                  );
                })}

                {dayPlans.length === 0 && dayDueTasks.length === 0 && (
                  <p className="text-[11px] text-slate-400 italic text-center pt-4">
                    Trống
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
