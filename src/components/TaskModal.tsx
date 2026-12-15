import { useEffect, useState } from 'react';
import { db } from '../db/database';
import type { Project, Task, TaskPriority, TaskStatus } from '../types/models';
import { getTodayStr, newId } from '../utils/tasklog';
import { Modal } from './Modal';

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
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('23:59');
  const [estimateHours, setEstimateHours] = useState('');
  const [note, setNote] = useState('');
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
    }
    setError('');
  }, [open, editingTask, defaultProjectId, projects]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Tên task không được để trống.');
      return;
    }
    if (trimmedTitle.length > 200) {
      setError('Tên task tối đa 200 ký tự.');
      return;
    }
    if (!projectId) {
      setError('Vui lòng chọn dự án / môn học.');
      return;
    }
    if (startDate && dueDate && dueDate < startDate) {
      setError('Hạn chót không được trước ngày bắt đầu (BR-02).');
      return;
    }

    const est = estimateHours.trim() ? Number(estimateHours) : undefined;
    if (est !== undefined && (Number.isNaN(est) || est < 0)) {
      setError('Giờ ước lượng phải là số không âm.');
      return;
    }

    const now = new Date().toISOString();

    if (editingTask) {
      await db.tasks.update(editingTask.id, {
        projectId,
        title: trimmedTitle,
        priority,
        status,
        startDate: startDate || undefined,
        dueDate: dueDate || undefined,
        dueTime: dueDate ? dueTime || '23:59' : undefined,
        estimateHours: est,
        note: note.trim() || undefined,
        updatedAt: now,
      });

      // BR-06: Khi chuyển sang Hoàn thành, hỏi để xoá kế hoạch tương lai
      if (editingTask.status !== 'DONE' && status === 'DONE') {
        const today = getTodayStr();
        const futurePlans = await db.timePlans
          .where('taskId')
          .equals(editingTask.id)
          .and((p) => p.planDate > today)
          .toArray();
        if (futurePlans.length > 0) {
          const ok = window.confirm(
            `Task này có ${futurePlans.length} kế hoạch giờ trong tương lai. Bạn có muốn xoá các kế hoạch đó không?`,
          );
          if (ok) {
            await db.timePlans.bulkDelete(futurePlans.map((p) => p.id));
          }
        }
      }

      onSaved?.(editingTask.id);
    } else {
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
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTask ? 'Chỉnh sửa task' : 'Thêm task mới'}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Tên task <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            autoFocus
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Ôn chương 3..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Dự án / Môn học <span className="text-red-500">*</span>
            </label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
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
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Giờ ước lượng
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              value={estimateHours}
              onChange={(e) => setEstimateHours(e.target.value)}
              placeholder="Ví dụ: 4"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Mức ưu tiên
            </label>
            <select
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
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Trạng thái
            </label>
            <select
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

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Ngày bắt đầu
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Ngày hạn chót
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Giờ hạn chót
            </label>
            <input
              type="time"
              disabled={!dueDate}
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Ghi chú
          </label>
          <textarea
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
  );
}
