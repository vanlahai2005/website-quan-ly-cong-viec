import {
  addDays,
  addMonths,
  eachDayOfInterval,
  format,
  getDay,
} from 'date-fns';
import { Repeat } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { db } from '../db/database';
import type {
  Project,
  RecurrenceFrequency,
  Task,
  TimePlan,
} from '../types/models';
import { WEEKDAY_OPTIONS } from '../utils/recurrence';
import {
  formatDisplayDate,
  formatHours,
  getTodayStr,
  newId,
} from '../utils/tasklog';
import { Modal } from './Modal';
import {
  RecurringScopeModal,
  type RecurringScope,
} from './RecurringScopeModal';

interface TimePlanModalProps {
  open: boolean;
  tasks: Task[];
  projects: Project[];
  defaultTaskId?: string;
  defaultPlanDate?: string;
  editingPlan?: TimePlan | null;
  onClose: () => void;
}

const QUICK_HOURS = [0.5, 1, 1.5, 2];

export function TimePlanModal({
  open,
  tasks,
  projects,
  defaultTaskId,
  defaultPlanDate,
  editingPlan,
  onClose,
}: TimePlanModalProps) {
  const formId = useId();
  const today = getTodayStr();
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const eligibleTasks = tasks.filter(
    (t) => t.status !== 'DONE' || t.id === editingPlan?.taskId,
  );

  const [taskId, setTaskId] = useState('');
  const [planDate, setPlanDate] = useState(today);
  const [hoursPart, setHoursPart] = useState('1');
  const [minutesPart, setMinutesPart] = useState('0');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('NONE');
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [untilDate, setUntilDate] = useState('');
  const [scopePromptOpen, setScopePromptOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingPlan) {
      setTaskId(editingPlan.taskId);
      setPlanDate(editingPlan.planDate >= today ? editingPlan.planDate : today);
      const h = Math.floor(editingPlan.hours);
      const m = Math.round((editingPlan.hours - h) * 60);
      setHoursPart(String(h));
      setMinutesPart(String(m));
      setFrequency('NONE');
      setWeekdays([getDay(new Date(`${editingPlan.planDate}T00:00:00`))]);
      setUntilDate('');
    } else {
      const initialTask =
        eligibleTasks.find((t) => t.id === defaultTaskId)?.id ||
        eligibleTasks[0]?.id ||
        '';
      const initialDate =
        defaultPlanDate && defaultPlanDate >= today ? defaultPlanDate : today;
      setTaskId(initialTask);
      setPlanDate(initialDate);
      setHoursPart('1');
      setMinutesPart('0');
      setFrequency('NONE');
      setWeekdays([getDay(new Date(`${initialDate}T00:00:00`))]);
      setUntilDate(
        format(addDays(new Date(`${initialDate}T00:00:00`), 28), 'yyyy-MM-dd'),
      );
    }
    setScopePromptOpen(false);
    setError('');
  }, [open, editingPlan, defaultTaskId, defaultPlanDate, today, eligibleTasks.length]);

  const handleFrequencyChange = (nextFreq: RecurrenceFrequency) => {
    setFrequency(nextFreq);
    if (error) setError('');
    const base = new Date(`${planDate || today}T00:00:00`);
    if (nextFreq === 'DAILY') {
      setUntilDate(format(addDays(base, 6), 'yyyy-MM-dd'));
    } else if (nextFreq === 'WEEKLY') {
      if (weekdays.length === 0) {
        setWeekdays([getDay(base)]);
      }
      setUntilDate(format(addDays(base, 28), 'yyyy-MM-dd'));
    } else if (nextFreq === 'MONTHLY') {
      setUntilDate(format(addMonths(base, 3), 'yyyy-MM-dd'));
    }
  };

  const toggleWeekday = (dayVal: number) => {
    if (error) setError('');
    setWeekdays((prev) =>
      prev.includes(dayVal)
        ? prev.filter((d) => d !== dayVal)
        : [...prev, dayVal],
    );
  };

  const setQuickHours = (val: number) => {
    const h = Math.floor(val);
    const m = Math.round((val - h) * 60);
    setHoursPart(String(h));
    setMinutesPart(String(m));
    if (error) setError('');
  };

  const hoursNum = Number(hoursPart);
  const minsNum = Number(minutesPart);
  const totalHours =
    (Number.isNaN(hoursNum) ? 0 : hoursNum) +
    (Number.isNaN(minsNum) ? 0 : minsNum) / 60;

  const computeTargetDates = (): string[] => {
    if (frequency === 'NONE') {
      return [planDate];
    }
    const start = new Date(`${planDate}T00:00:00`);
    const end = untilDate ? new Date(`${untilDate}T00:00:00`) : addDays(start, 28);
    if (end < start) return [];

    if (frequency === 'DAILY') {
      return eachDayOfInterval({ start, end })
        .slice(0, 60)
        .map((d) => format(d, 'yyyy-MM-dd'));
    }

    if (frequency === 'WEEKLY') {
      const set = new Set(weekdays);
      return eachDayOfInterval({ start, end })
        .filter((d) => set.has(getDay(d)))
        .slice(0, 60)
        .map((d) => format(d, 'yyyy-MM-dd'));
    }

    const dates: string[] = [];
    let step = 0;
    while (dates.length < 24) {
      const d = addMonths(start, step);
      if (d > end) break;
      dates.push(format(d, 'yyyy-MM-dd'));
      step += 1;
    }
    return dates;
  };

  const applyEditWithScope = async (scope: RecurringScope) => {
    if (!editingPlan) return;
    const roundedHours = Math.round(totalHours * 100) / 100;
    const allExistingPlans = await db.timePlans.toArray();

    if (scope === 'THIS' || !editingPlan.seriesId) {
      const otherHours = allExistingPlans
        .filter((p) => p.planDate === planDate && p.id !== editingPlan.id)
        .reduce((sum, p) => sum + p.hours, 0);
      if (otherHours + roundedHours > 24) {
        setScopePromptOpen(false);
        setError(
          `Tổng kế hoạch ngày ${formatDisplayDate(planDate)} đã có ${formatHours(otherHours)}. Tổng trong ngày không được vượt quá 24h.`,
        );
        return;
      }
      await db.timePlans.update(editingPlan.id, {
        taskId,
        planDate,
        hours: roundedHours,
      });
    } else {
      const seriesPlans = allExistingPlans.filter(
        (p) => p.seriesId === editingPlan.seriesId,
      );
      const targets =
        scope === 'ALL'
          ? seriesPlans
          : seriesPlans.filter((p) => p.planDate >= editingPlan.planDate);
      const targetIds = new Set(targets.map((p) => p.id));

      for (const target of targets) {
        const otherHours = allExistingPlans
          .filter((p) => p.planDate === target.planDate && !targetIds.has(p.id))
          .reduce((sum, p) => sum + p.hours, 0);
        if (otherHours + roundedHours > 24) {
          setScopePromptOpen(false);
          setError(
            `Tổng kế hoạch ngày ${formatDisplayDate(target.planDate)} vượt quá 24h nếu cập nhật hàng loạt.`,
          );
          return;
        }
      }

      await Promise.all(
        targets.map((p) =>
          db.timePlans.update(p.id, {
            taskId,
            hours: roundedHours,
          }),
        ),
      );
    }

    setScopePromptOpen(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskId) {
      setError('Vui lòng chọn task chưa hoàn thành.');
      return;
    }
    if (!planDate || planDate < today) {
      setError('Kế hoạch giờ chỉ đặt cho hôm nay hoặc tương lai.');
      return;
    }
    if (
      Number.isNaN(hoursNum) ||
      Number.isNaN(minsNum) ||
      hoursNum < 0 ||
      minsNum < 0
    ) {
      setError('Giờ và phút không được là số âm.');
      return;
    }
    if (totalHours <= 0) {
      setError('Số giờ dự định phải lớn hơn 0.');
      return;
    }
    if (frequency === 'WEEKLY' && weekdays.length === 0) {
      setError('Vui lòng chọn ít nhất 1 thứ trong tuần.');
      return;
    }
    if (frequency !== 'NONE' && untilDate && untilDate < planDate) {
      setError('Ngày kết thúc lặp lại phải từ ngày bắt đầu trở đi.');
      return;
    }

    if (editingPlan && editingPlan.seriesId && frequency === 'NONE') {
      setScopePromptOpen(true);
      return;
    }

    const targetDates = computeTargetDates();
    if (targetDates.length === 0) {
      setError('Không có ngày nào phù hợp trong khoảng đã chọn.');
      return;
    }

    const allExistingPlans = await db.timePlans.toArray();
    for (const d of targetDates) {
      const hasSameTaskOnDate =
        editingPlan &&
        d !== planDate &&
        allExistingPlans.some((p) => p.taskId === taskId && p.planDate === d);
      if (hasSameTaskOnDate) continue;

      const otherHours = allExistingPlans
        .filter((p) => p.planDate === d && p.id !== editingPlan?.id)
        .reduce((sum, p) => sum + p.hours, 0);
      if (otherHours + totalHours > 24) {
        setError(
          `Tổng kế hoạch ngày ${formatDisplayDate(d)} đã có ${formatHours(otherHours)}. Tổng trong ngày không được vượt quá 24h.`,
        );
        return;
      }
    }

    const roundedHours = Math.round(totalHours * 100) / 100;

    if (editingPlan) {
      const newSeriesId =
        frequency !== 'NONE'
          ? editingPlan.seriesId || newId('pseries')
          : editingPlan.seriesId;

      await db.timePlans.update(editingPlan.id, {
        taskId,
        planDate,
        hours: roundedHours,
        seriesId: newSeriesId,
      });

      if (frequency !== 'NONE') {
        const extraDates = targetDates.filter(
          (d) =>
            d !== planDate &&
            !allExistingPlans.some(
              (p) => p.taskId === taskId && p.planDate === d,
            ),
        );
        if (extraDates.length > 0) {
          const now = new Date().toISOString();
          await db.timePlans.bulkAdd(
            extraDates.map((d) => ({
              id: newId('plan'),
              taskId,
              planDate: d,
              hours: roundedHours,
              seriesId: newSeriesId,
              createdAt: now,
            })),
          );
        }
      }
    } else {
      const now = new Date().toISOString();
      const seriesId = frequency !== 'NONE' ? newId('pseries') : undefined;
      await db.timePlans.bulkAdd(
        targetDates.map((d) => ({
          id: newId('plan'),
          taskId,
          planDate: d,
          hours: roundedHours,
          seriesId,
          createdAt: now,
        })),
      );
    }

    onClose();
  };

  const selectedTaskTitle =
    tasks.find((t) => t.id === taskId)?.title ?? 'Kế hoạch giờ';

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={editingPlan ? 'Sửa / Dời kế hoạch giờ' : 'Thêm kế hoạch giờ'}
      >
        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor={`${formId}-task`}
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Task <span className="text-red-500">*</span>
            </label>
            <select
              id={`${formId}-task`}
              value={taskId}
              onChange={(e) => {
                setTaskId(e.target.value);
                if (error) setError('');
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {eligibleTasks.length === 0 && (
                <option value="">Không có task chưa hoàn thành</option>
              )}
              {eligibleTasks.map((t) => {
                const p = projectMap.get(t.projectId);
                const dueSuffix = t.dueDate
                  ? ` (Hạn: ${formatDisplayDate(t.dueDate)})`
                  : '';
                return (
                  <option key={t.id} value={t.id}>
                    {p ? `[${p.name}] ` : ''}
                    {t.title}
                    {dueSuffix}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${formId}-date`}
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              {frequency === 'NONE'
                ? 'Ngày dự định (hôm nay hoặc ngày tới)'
                : 'Ngày bắt đầu kế hoạch'}
            </label>
            <input
              id={`${formId}-date`}
              type="date"
              min={today}
              value={planDate}
              onChange={(e) => {
                setPlanDate(e.target.value);
                if (error) setError('');
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Số giờ dự định
            </span>
            <div className="flex flex-wrap gap-2">
              {QUICK_HOURS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuickHours(q)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    Math.abs(totalHours - q) < 0.01
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {q}h
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label
                  htmlFor={`${formId}-hours`}
                  className="text-[11px] text-slate-500"
                >
                  Giờ
                </label>
                <input
                  id={`${formId}-hours`}
                  type="number"
                  min="0"
                  max="24"
                  value={hoursPart}
                  onChange={(e) => {
                    setHoursPart(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label
                  htmlFor={`${formId}-mins`}
                  className="text-[11px] text-slate-500"
                >
                  Phút
                </label>
                <input
                  id={`${formId}-mins`}
                  type="number"
                  min="0"
                  max="59"
                  step="5"
                  value={minutesPart}
                  onChange={(e) => {
                    setMinutesPart(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor={`${formId}-freq`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <Repeat className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Lặp lại kế hoạch
              </label>
              <select
                id={`${formId}-freq`}
                value={frequency}
                onChange={(e) =>
                  handleFrequencyChange(e.target.value as RecurrenceFrequency)
                }
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="NONE">Không lặp lại</option>
                <option value="DAILY">Lặp trong ngày (hằng ngày)</option>
                <option value="WEEKLY">Lặp trong tuần (chọn thứ)</option>
                <option value="MONTHLY">Lặp trong tháng (hằng tháng)</option>
              </select>
            </div>

            {frequency === 'WEEKLY' && (
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAY_OPTIONS.map((w) => {
                  const active = weekdays.includes(w.value);
                  return (
                    <button
                      key={w.value}
                      type="button"
                      onClick={() => toggleWeekday(w.value)}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {w.short}
                    </button>
                  );
                })}
              </div>
            )}

            {frequency !== 'NONE' && (
              <div className="flex items-center justify-between gap-3 text-xs">
                <label
                  htmlFor={`${formId}-until`}
                  className="text-slate-600 dark:text-slate-400"
                >
                  Lặp đến ngày:
                </label>
                <input
                  id={`${formId}-until`}
                  type="date"
                  min={planDate || today}
                  value={untilDate}
                  onChange={(e) => {
                    setUntilDate(e.target.value);
                    if (error) setError('');
                  }}
                  className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            )}
          </div>

          {error && <p className="text-xs text-red-500">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Huỷ
            </button>
            <button
              type="submit"
              disabled={eligibleTasks.length === 0}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {editingPlan ? 'Lưu thay đổi' : 'Lưu kế hoạch'}
            </button>
          </div>
        </form>
      </Modal>

      <RecurringScopeModal
        open={scopePromptOpen}
        mode="edit"
        taskTitle={selectedTaskTitle}
        onCancel={() => setScopePromptOpen(false)}
        onConfirm={(scope) => void applyEditWithScope(scope)}
      />
    </>
  );
}
