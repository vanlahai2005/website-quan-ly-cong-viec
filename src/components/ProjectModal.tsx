import { useEffect, useId, useState } from 'react';
import { db } from '../db/database';
import type { Project, ProjectType } from '../types/models';
import { newId } from '../utils/tasklog';
import { Modal } from './Modal';

const COLOR_PRESETS = [
  '#3b82f6',
  '#10b981',
  '#8b5cf6',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#06b6d4',
  '#64748b',
];

interface ProjectModalProps {
  open: boolean;
  editingProject?: Project | null;
  onClose: () => void;
  onSaved?: (projectId: string) => void;
}

export function ProjectModal({
  open,
  editingProject,
  onClose,
  onSaved,
}: ProjectModalProps) {
  const formId = useId();
  const [name, setName] = useState('');
  const [type, setType] = useState<ProjectType>('SUBJECT');
  const [color, setColor] = useState(COLOR_PRESETS[0]);
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingProject) {
      setName(editingProject.name);
      setType(editingProject.type);
      setColor(editingProject.color);
      setDescription(editingProject.description ?? '');
    } else {
      setName('');
      setType('SUBJECT');
      setColor(COLOR_PRESETS[0]);
      setDescription('');
    }
    setError('');
  }, [open, editingProject]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Tên dự án / môn học không được để trống.');
      return;
    }

    if (editingProject) {
      await db.projects.update(editingProject.id, {
        name: name.trim(),
        type,
        color,
        description: description.trim() || undefined,
      });
      onSaved?.(editingProject.id);
    } else {
      const id = newId('proj');
      await db.projects.add({
        id,
        name: name.trim(),
        type,
        color,
        description: description.trim() || undefined,
        archived: false,
        createdAt: new Date().toISOString(),
      });
      onSaved?.(id);
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingProject ? 'Chỉnh sửa dự án / môn học' : 'Thêm dự án / môn học'}
    >
      <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <label
            htmlFor={`${formId}-name`}
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
          >
            Tên dự án / môn học <span className="text-red-500">*</span>
          </label>
          <input
            id={`${formId}-name`}
            type="text"
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError('');
            }}
            placeholder="Ví dụ: Kinh tế Vĩ mô, Freelance A..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={`${formId}-type`}
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Loại
            </label>
            <select
              id={`${formId}-type`}
              value={type}
              onChange={(e) => setType(e.target.value as ProjectType)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="SUBJECT">Môn học</option>
              <option value="PROJECT">Dự án</option>
            </select>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Màu sắc
            </span>
            <div className="grid grid-cols-4 gap-2 w-fit py-1">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Chọn màu ${c}`}
                  onClick={() => setColor(c)}
                  className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                    color === c
                      ? 'ring-2 ring-offset-2 ring-blue-500 dark:ring-offset-slate-900 scale-110'
                      : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor={`${formId}-desc`}
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
          >
            Mô tả (tuỳ chọn)
          </label>
          <textarea
            id={`${formId}-desc`}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ghi chú ngắn về môn học hoặc dự án..."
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
            className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
          >
            {editingProject ? 'Lưu thay đổi' : 'Tạo mới'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
