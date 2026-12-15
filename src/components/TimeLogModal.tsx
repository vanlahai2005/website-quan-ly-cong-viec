import { useEffect, useId, useState } from 'react';
import { db } from '../db/database';
import type { Project, Task, TimeLog } from '../types/models';
import {
  formatDisplayDate,
  formatHours,
  getTodayStr,
  newId,
} from '../utils/tasklog';
import { Modal } from './Modal';

interface TimeLogModalProps {
  open: boolean;
  tasks: Task[];
  projects: Project[];
  defaultTaskId?: string;
  defaultWorkDate?: string;
  defaultHours?: number;
  planId?: string;
  editingLog?: TimeLog | null;
  onClose: () => void;
}

const QUICK_HOURS = [0.5, 1, 1.5, 2];

export function TimeLogModal({
  open,
  tasks,
  projects,
  defaultTaskId,
  defaultWorkDate,
  defaultHours,
  planId,
  editingLog,
  onClose,
}: TimeLogModalProps) {
  const formId = useId();
  const today = getTodayStr();
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const [taskId, setTaskId] = useState('');
  const [workDate, setWorkDate] = useState(today);
  const [hoursPart, setHoursPart] = useState('1');
  const [minutesPart, setMinutesPart] = useState('0');
  const [note, setNote] = useState('');
  const [switchToDoing, setSwitchToDoing] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingLog) {
      setTaskId(editingLog.taskId);
      setWorkDate(editingLog.workDate);
      const h = Math.floor(editingLog.hours);
      const m = Math.round((editingLog.hours - h) * 60);
      setHoursPart(String(h));
      setMinutesPart(String(m));
      setNote(editingLog.note ?? '');
      setSwitchToDoing(false);
    } else {
      setTaskId(defaultTaskId || tasks[0]?.id || '');
      setWorkDate(
        defaultWorkDate && defaultWorkDate <= today ? defaultWorkDate : today,
      );
      const initialHours = defaultHours ?? 1;
      const h = Math.floor(initialHours);
      const m = Math.round((initialHours - h) * 60);
      setHoursPart(String(h));
      setMinutesPart(String(m));
      setNote('');
      setSwitchToDoing(true);
    }
    setError('');
  }, [open, editingLog, defaultTaskId, defaultWorkDate, defaultHours, tasks, today]);

  const selectedTask = tasks.find((t) => t.id === taskId);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskId) {
      setError('Vui lòng chọn task.');
      return;
    }
    if (!workDate || workDate > today) {
      setError('Giờ thực tế chỉ được ghi cho hôm nay hoặc quá khứ.');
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
      setError('Số giờ phải lớn hơn 0.');
      return;
    }

    const existingLogsOnDay = await db.timeLogs
      .where('workDate')
      .equals(workDate)
      .toArray();
    const otherHours = existingLogsOnDay
      .filter((l) => l.id !== editingLog?.id)
      .reduce((sum, l) => sum + l.hours, 0);

    if (otherHours + totalHours > 24) {
      setError(
        `Tổng giờ thực tế ngày ${formatDisplayDate(workDate)} đã có ${formatHours(otherHours)}. Tổng trong ngày không được vượt quá 24h.`,
      );
      return;
    }

    const roundedHours = Math.round(totalHours * 100) / 100;

    if (editingLog) {
      await db.timeLogs.update(editingLog.id, {
        taskId,
        workDate,
        hours: roundedHours,
        note: note.trim() || undefined,
      });
    } else {
      await db.timeLogs.add({
        id: newId('log'),
        taskId,
        workDate,
        hours: roundedHours,
        note: note.trim() || undefined,
        planId,
        createdAt: new Date().toISOString(),
      });

      if (selectedTask?.status === 'TODO' && switchToDoing) {
        await db.tasks.update(selectedTask.id, {
          status: 'DOING',
          updatedAt: new Date().toISOString(),
        });
      }
    }

    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingLog ? 'Sửa nhật ký giờ' : 'Ghi giờ thực tế'}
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
            {tasks.length === 0 && <option value="">Chưa có task nào</option>}
            {tasks.map((t) => {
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
            Ngày làm (hôm nay hoặc ghi bù ngày trước)
          </label>
          <input
            id={`${formId}-date`}
            type="date"
            max={today}
            value={workDate}
            onChange={(e) => {
              setWorkDate(e.target.value);
              if (error) setError('');
            }}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Thời lượng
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

        <div>
          <label
            htmlFor={`${formId}-note`}
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
          >
            Ghi chú (tuỳ chọn)
          </label>
          <input
            id={`${formId}-note`}
            type="text"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              if (error) setError('');
            }}
            placeholder="Ví dụ: Đọc xong phần lý thuyết..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        {!editingLog && selectedTask?.status === 'TODO' && (
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={switchToDoing}
              onChange={(e) => setSwitchToDoing(e.target.checked)}
              className="rounded"
            />
            <span>Chuyển trạng thái task từ &quot;Chưa làm&quot; sang &quot;Đang làm&quot;</span>
          </label>
        )}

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
            disabled={tasks.length === 0}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {editingLog ? 'Lưu thay đổi' : 'Lưu nhật ký'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
