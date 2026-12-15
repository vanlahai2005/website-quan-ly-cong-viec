import { useEffect, useState } from 'react';
import { db } from '../db/database';
import type { Project, Task, TimePlan } from '../types/models';
import { formatHours, getTodayStr, newId } from '../utils/tasklog';
import { Modal } from './Modal';

interface TimePlanModalProps {
  open: boolean;
  tasks: Task[];
  projects: Project[];
  defaultTaskId?: string;
  editingPlan?: TimePlan | null;
  onClose: () => void;
}

const QUICK_HOURS = [0.5, 1, 1.5, 2];

export function TimePlanModal({
  open,
  tasks,
  projects,
  defaultTaskId,
  editingPlan,
  onClose,
}: TimePlanModalProps) {
  const today = getTodayStr();
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  // BR-05: Không tạo kế hoạch mới cho task đã Hoàn thành
  const eligibleTasks = tasks.filter(
    (t) => t.status !== 'DONE' || t.id === editingPlan?.taskId,
  );

  const [taskId, setTaskId] = useState('');
  const [planDate, setPlanDate] = useState(today);
  const [hoursPart, setHoursPart] = useState('1');
  const [minutesPart, setMinutesPart] = useState('0');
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
    } else {
      const initialTask =
        eligibleTasks.find((t) => t.id === defaultTaskId)?.id ||
        eligibleTasks[0]?.id ||
        '';
      setTaskId(initialTask);
      setPlanDate(today);
      setHoursPart('1');
      setMinutesPart('0');
    }
    setError('');
  }, [open, editingPlan, defaultTaskId, today, eligibleTasks.length]);

  const setQuickHours = (val: number) => {
    const h = Math.floor(val);
    const m = Math.round((val - h) * 60);
    setHoursPart(String(h));
    setMinutesPart(String(m));
  };

  const totalHours =
    (Number(hoursPart) || 0) + (Number(minutesPart) || 0) / 60;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskId) {
      setError('Vui lòng chọn task chưa hoàn thành.');
      return;
    }
    if (!planDate || planDate < today) {
      setError('Kế hoạch giờ chỉ đặt cho hôm nay hoặc tương lai (BR-04).');
      return;
    }
    if (totalHours <= 0) {
      setError('Số giờ dự định phải lớn hơn 0.');
      return;
    }

    const existingPlansOnDay = await db.timePlans
      .where('planDate')
      .equals(planDate)
      .toArray();
    const otherHours = existingPlansOnDay
      .filter((p) => p.id !== editingPlan?.id)
      .reduce((sum, p) => sum + p.hours, 0);

    if (otherHours + totalHours > 24) {
      setError(
        `Tổng kế hoạch ngày ${planDate} đã có ${formatHours(otherHours)}. Tổng trong ngày không được vượt quá 24h (BR-03).`,
      );
      return;
    }

    const roundedHours = Math.round(totalHours * 100) / 100;

    if (editingPlan) {
      await db.timePlans.update(editingPlan.id, {
        taskId,
        planDate,
        hours: roundedHours,
      });
    } else {
      await db.timePlans.add({
        id: newId('plan'),
        taskId,
        planDate,
        hours: roundedHours,
        createdAt: new Date().toISOString(),
      });
    }

    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingPlan ? 'Sửa / Dời kế hoạch giờ' : 'Thêm kế hoạch giờ'}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Task <span className="text-red-500">*</span>
          </label>
          <select
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            {eligibleTasks.length === 0 && (
              <option value="">Không có task chưa hoàn thành</option>
            )}
            {eligibleTasks.map((t) => {
              const p = projectMap.get(t.projectId);
              return (
                <option key={t.id} value={t.id}>
                  {p ? `[${p.name}] ` : ''}
                  {t.title}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Ngày dự định (hôm nay hoặc ngày tới)
          </label>
          <input
            type="date"
            min={today}
            value={planDate}
            onChange={(e) => setPlanDate(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Số giờ dự định
          </label>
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
              <span className="text-[11px] text-slate-500">Giờ</span>
              <input
                type="number"
                min="0"
                max="24"
                value={hoursPart}
                onChange={(e) => setHoursPart(e.target.value)}
                className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <span className="text-[11px] text-slate-500">Phút</span>
              <input
                type="number"
                min="0"
                max="59"
                step="5"
                value={minutesPart}
                onChange={(e) => setMinutesPart(e.target.value)}
                className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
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
  );
}
