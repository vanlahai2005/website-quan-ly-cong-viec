import { getDay } from 'date-fns';
import { Repeat } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { db } from '../db/database';
import type {
  Project,
  RecurrenceFrequency,
  RecurrenceRule,
  Task,
  TaskPriority,
  TaskStatus,
} from '../types/models';
import {
  getFirstOccurrenceDate,
  revertNextOccurrenceOnUncomplete,
  spawnNextOccurrenceIfNeeded,
  WEEKDAY_OPTIONS,
} from '../utils/recurrence';
import { getTodayStr, newId } from '../utils/tasklog';
import { ConfirmModal } from './ConfirmModal';
import { Modal } from './Modal';
import {
  RecurringScopeModal,
  type RecurringScope,
} from './RecurringScopeModal';

interface TaskModalProps {
  open: boolean;
  projects: Project[];
  defaultProjectId?: string;
  editingTask?: Task | null;
  onClose: () => void;
  onSaved?: (taskId: string) => void;
}

export function TaskModal({
  open,
  projects,
  defaultProjectId,
  editingTask,
  onClose,
  onSaved,
}: TaskModalProps) {
  const formId = useId();
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('23:59');
  const [estimateHours, setEstimateHours] = useState('');
  const [note, setNote] = useState('');

  const [frequency, setFrequency] = useState<RecurrenceFrequency>('NONE');
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [endMode, setEndMode] = useState<'CONTINUOUS' | 'UNTIL'>('CONTINUOUS');
  const [untilDate, setUntilDate] = useState('');

  const [scopePromptOpen, setScopePromptOpen] = useState(false);
  const [futurePlanIdsToConfirm, setFuturePlanIdsToConfirm] = useState<
    string[] | null
  >(null);
  const [savedTaskIdAfterConfirm, setSavedTaskIdAfterConfirm] = useState<
    string | null
  >(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setProjectId(editingTask.projectId);
      setPriority(editingTask.priority);
      setStatus(editingTask.status);
      setStartDate(editingTask.startDate ?? '');
      setDueDate(editingTask.dueDate ?? '');
      setDueTime(editingTask.dueTime ?? '23:59');
      setEstimateHours(
        editingTask.estimateHours !== undefined
          ? String(editingTask.estimateHours)
          : '',
      );
      setNote(editingTask.note ?? '');
      const rec = editingTask.recurrence;
      setFrequency(rec?.frequency ?? 'NONE');
      setWeekdays(rec?.weekdays ?? []);
      setEndMode(rec?.untilDate ? 'UNTIL' : 'CONTINUOUS');
      setUntilDate(rec?.untilDate ?? '');
    } else {
      setTitle('');
      setProjectId(defaultProjectId || projects[0]?.id || '');
      setPriority('MEDIUM');
      setStatus('TODO');
      setStartDate('');
      setDueDate('');
      setDueTime('23:59');
      setEstimateHours('');
      setNote('');
      setFrequency('NONE');
      setWeekdays([]);
      setEndMode('CONTINUOUS');
      setUntilDate('');
    }
    setScopePromptOpen(false);
    setFuturePlanIdsToConfirm(null);
    setSavedTaskIdAfterConfirm(null);
    setError('');
  }, [open, editingTask, defaultProjectId, projects]);

  const handleFrequencyChange = (nextFreq: RecurrenceFrequency) => {
    setFrequency(nextFreq);
    if (error) setError('');
    if (nextFreq === 'WEEKLY' && weekdays.length === 0) {
      const refDate = dueDate || startDate || getTodayStr();
      setWeekdays([getDay(new Date(`${refDate}T00:00:00`))]);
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

  const buildRule = (): RecurrenceRule | undefined => {
    if (frequency === 'NONE') return undefined;
    return {
      frequency,
      weekdays: frequency === 'WEEKLY' ? weekdays : undefined,
      untilDate: endMode === 'UNTIL' && untilDate ? untilDate : undefined,
    };
  };

  const validateForm = (): boolean => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Tên task không được để trống.');
      return false;
    }
    if (trimmedTitle.length > 200) {
      setError('Tên task tối đa 200 ký tự.');
      return false;
    }
    if (!projectId) {
      setError('Vui lòng chọn dự án / môn học.');
      return false;
    }
    if (startDate && dueDate && dueDate < startDate) {
      setError('Hạn chót không được trước ngày bắt đầu.');
      return false;
    }
    const est = estimateHours.trim() ? Number(estimateHours) : undefined;
    if (est !== undefined && (Number.isNaN(est) || est < 0)) {
      setError('Giờ ước lượng phải là số không âm.');
      return false;
    }
    if (frequency === 'WEEKLY' && weekdays.length === 0) {
      setError('Vui lòng chọn ít nhất 1 thứ trong tuần để lặp lại.');
      return false;
    }
    if (frequency !== 'NONE' && endMode === 'UNTIL' && !untilDate) {
      setError('Vui lòng chọn ngày kết thúc lặp lại.');
      return false;
    }
    return true;
  };

  const applyEditWithScope = async (scope: RecurringScope) => {
    if (!editingTask) return;
    const trimmedTitle = title.trim();
    const est = estimateHours.trim() ? Number(estimateHours) : undefined;
    const now = new Date().toISOString();
    const rule = buildRule();

    const baseUpdates = {
      projectId,
      title: trimmedTitle,
      priority,
      dueTime: dueDate || editingTask.dueDate ? dueTime || '23:59' : undefined,
      estimateHours: est,
      note: note.trim() || undefined,
      updatedAt: now,
    };

    if (scope === 'THIS' || !editingTask.recurrenceGroupId) {
      await db.tasks.update(editingTask.id, {
        ...baseUpdates,
        status,
        startDate: startDate || undefined,
        dueDate: dueDate || undefined,
        recurrence: rule,
      });

      if (editingTask.status !== 'DONE' && status === 'DONE') {
        const updatedTask = await db.tasks.get(editingTask.id);
        if (updatedTask) {
          await spawnNextOccurrenceIfNeeded(updatedTask);
        }
        if (!editingTask.recurrenceGroupId) {
          const today = getTodayStr();
          const futurePlans = await db.timePlans
            .where('taskId')
            .equals(editingTask.id)
            .and((p) => p.planDate > today)
            .toArray();
          if (futurePlans.length > 0) {
            setScopePromptOpen(false);
            setSavedTaskIdAfterConfirm(editingTask.id);
            setFuturePlanIdsToConfirm(futurePlans.map((p) => p.id));
            return;
          }
        }
      } else if (editingTask.status === 'DONE' && status !== 'DONE') {
        await revertNextOccurrenceOnUncomplete(editingTask);
      }
    } else {
      const groupTasks = await db.tasks
        .filter((t) => t.recurrenceGroupId === editingTask.recurrenceGroupId)
        .toArray();

      const targetTasks =
        scope === 'ALL'
          ? groupTasks
          : groupTasks.filter(
              (t) => (t.dueDate ?? '') >= (editingTask.dueDate ?? ''),
            );

      await Promise.all(
        targetTasks.map((t) =>
          db.tasks.update(t.id, {
            ...baseUpdates,
            recurrence: rule,
            ...(t.id === editingTask.id ? { status } : {}),
          }),
        ),
      );
    }

    setScopePromptOpen(false);
    onSaved?.(editingTask.id);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    if (editingTask) {
      if (editingTask.recurrenceGroupId) {
        setScopePromptOpen(true);
        return;
      }
      await applyEditWithScope('THIS');
      return;
    }

    const trimmedTitle = title.trim();
    const est = estimateHours.trim() ? Number(estimateHours) : undefined;
    const now = new Date().toISOString();
    const rule = buildRule();

    if (!rule) {
      const id = newId('task');
      await db.tasks.add({
        id,
        projectId,
        title: trimmedTitle,
        priority,
        status,
        startDate: startDate || undefined,
        dueDate: dueDate || undefined,
        dueTime: dueDate ? dueTime || '23:59' : undefined,
        estimateHours: est,
        note: note.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      });
      onSaved?.(id);
      onClose();
      return;
    }

    const anchorDate = dueDate || startDate || getTodayStr();
    const firstDate = getFirstOccurrenceDate(anchorDate, rule) ?? anchorDate;
    const groupId = newId('rec');
    const id = newId('task');

    const newTask: Task = {
      id,
      projectId,
      title: trimmedTitle,
      priority,
      status,
      startDate: startDate ? firstDate : undefined,
      dueDate: firstDate,
      dueTime: dueTime || '23:59',
      estimateHours: est,
      note: note.trim() || undefined,
      recurrence: rule,
      recurrenceGroupId: groupId,
      createdAt: now,
      updatedAt: now,
    };

    await db.tasks.add(newTask);
    if (status === 'DONE') {
      await spawnNextOccurrenceIfNeeded(newTask);
    }
    onSaved?.(id);
    onClose();
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={editingTask ? 'Chỉnh sửa task' : 'Thêm task mới'}
      >
        <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor={`${formId}-title`}
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Tên task <span className="text-red-500">*</span>
            </label>
            <input
              id={`${formId}-title`}
              type="text"
              autoFocus
              maxLength={200}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ví dụ: Học tiếng Anh tối Thứ 5..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={`${formId}-project`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Dự án / Môn học <span className="text-red-500">*</span>
              </label>
              <select
                id={`${formId}-project`}
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  if (error) setError('');
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {projects.length === 0 && (
                  <option value="">Chưa có dự án / môn học</option>
                )}
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={`${formId}-est`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Giờ ước lượng
              </label>
              <input
                id={`${formId}-est`}
                type="number"
                step="0.5"
                min="0"
                value={estimateHours}
                onChange={(e) => {
                  setEstimateHours(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Ví dụ: 2"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={`${formId}-priority`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Mức ưu tiên
              </label>
              <select
                id={`${formId}-priority`}
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="URGENT">Khẩn cấp</option>
                <option value="HIGH">Cao</option>
                <option value="MEDIUM">Trung bình</option>
                <option value="LOW">Thấp</option>
              </select>
            </div>

            <div>
              <label
                htmlFor={`${formId}-status`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Trạng thái
              </label>
              <select
                id={`${formId}-status`}
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="TODO">Chưa làm</option>
                <option value="DOING">Đang làm</option>
                <option value="DONE">Hoàn thành</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor={`${formId}-start`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Ngày bắt đầu
              </label>
              <input
                id={`${formId}-start`}
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (error) setError('');
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-due`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Ngày hạn chót
              </label>
              <input
                id={`${formId}-due`}
                type="date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  if (error) setError('');
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label
                htmlFor={`${formId}-duetime`}
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Giờ hạn chót
              </label>
              <input
                id={`${formId}-duetime`}
                type="time"
                disabled={!dueDate && frequency === 'NONE'}
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor={`${formId}-freq`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <Repeat className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Lặp lại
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
                <option value="DAILY">Hằng ngày</option>
                <option value="WEEKLY">Hằng tuần (chọn thứ)</option>
                <option value="MONTHLY">Hằng tháng</option>
              </select>
            </div>

            {frequency === 'WEEKLY' && (
              <div className="space-y-1.5">
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  Lặp lại vào thứ:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_OPTIONS.map((w) => {
                    const active = weekdays.includes(w.value);
                    return (
                      <button
                        key={w.value}
                        type="button"
                        onClick={() => toggleWeekday(w.value)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer transition-colors ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-400'
                        }`}
                      >
                        {w.short}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {frequency !== 'NONE' && (
              <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="rec-end"
                    checked={endMode === 'CONTINUOUS'}
                    onChange={() => {
                      setEndMode('CONTINUOUS');
                      if (error) setError('');
                    }}
                  />
                  <span>Lặp liên tục</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="rec-end"
                    checked={endMode === 'UNTIL'}
                    onChange={() => {
                      setEndMode('UNTIL');
                      if (error) setError('');
                    }}
                  />
                  <span>Đến ngày</span>
                </label>
                {endMode === 'UNTIL' && (
                  <input
                    type="date"
                    min={dueDate || getTodayStr()}
                    value={untilDate}
                    onChange={(e) => {
                      setUntilDate(e.target.value);
                      if (error) setError('');
                    }}
                    className="px-2 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                )}
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor={`${formId}-note`}
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Ghi chú
            </label>
            <textarea
              id={`${formId}-note`}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nội dung chi tiết hoặc tài liệu cần xem..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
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
              disabled={projects.length === 0}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {editingTask ? 'Lưu thay đổi' : 'Tạo task'}
            </button>
          </div>
        </form>
      </Modal>

      <RecurringScopeModal
        open={scopePromptOpen}
        mode="edit"
        taskTitle={editingTask?.title ?? ''}
        onCancel={() => setScopePromptOpen(false)}
        onConfirm={(scope) => void applyEditWithScope(scope)}
      />

      <ConfirmModal
        open={futurePlanIdsToConfirm !== null}
        title="Xoá kế hoạch tương lai?"
        message={`Task này có ${futurePlanIdsToConfirm?.length ?? 0} kế hoạch giờ trong tương lai. Bạn có muốn xoá các kế hoạch đó không?`}
        confirmLabel="Xoá kế hoạch"
        cancelLabel="Giữ lại"
        danger
        onCancel={() => {
          setFuturePlanIdsToConfirm(null);
          if (savedTaskIdAfterConfirm) onSaved?.(savedTaskIdAfterConfirm);
          onClose();
        }}
        onConfirm={async () => {
          if (futurePlanIdsToConfirm?.length) {
            await db.timePlans.bulkDelete(futurePlanIdsToConfirm);
          }
          setFuturePlanIdsToConfirm(null);
          if (savedTaskIdAfterConfirm) onSaved?.(savedTaskIdAfterConfirm);
          onClose();
        }}
      />
    </>
  );
}
