import { useState } from 'react';
import { Modal } from './Modal';

export type RecurringScope = 'THIS' | 'FOLLOWING' | 'ALL';

interface RecurringScopeModalProps {
  open: boolean;
  mode: 'delete' | 'edit';
  taskTitle: string;
  onCancel: () => void;
  onConfirm: (scope: RecurringScope) => void;
}

export function RecurringScopeModal({
  open,
  mode,
  taskTitle,
  onCancel,
  onConfirm,
}: RecurringScopeModalProps) {
  const [scope, setScope] = useState<RecurringScope>('THIS');

  const isDelete = mode === 'delete';

  return (
    <Modal
      open={open}
      onClose={onCancel}
      maxWidthClass="max-w-sm"
      title={isDelete ? 'Xoá task lặp lại' : 'Chỉnh sửa task lặp lại'}
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Task <strong className="text-slate-800 dark:text-slate-200">"{taskTitle}"</strong> thuộc một chuỗi lặp lại. Bạn muốn áp dụng cho phạm vi nào?
        </p>

        <div className="space-y-2.5 text-sm">
          <label className="flex items-center gap-2.5 cursor-pointer p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60">
            <input
              type="radio"
              name="rec-scope"
              checked={scope === 'THIS'}
              onChange={() => setScope('THIS')}
            />
            <span>Chỉ task này</span>
          </label>

          <label className="flex items-center gap-2.5 cursor-pointer p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60">
            <input
              type="radio"
              name="rec-scope"
              checked={scope === 'FOLLOWING'}
              onChange={() => setScope('FOLLOWING')}
            />
            <span>Task này và các task tiếp theo</span>
          </label>

          <label className="flex items-center gap-2.5 cursor-pointer p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60">
            <input
              type="radio"
              name="rec-scope"
              checked={scope === 'ALL'}
              onChange={() => setScope('ALL')}
            />
            <span>Tất cả các task trong chuỗi</span>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Huỷ
          </button>
          <button
            type="button"
            onClick={() => onConfirm(scope)}
            className={`px-4 py-2 rounded-lg text-sm font-medium text-white cursor-pointer ${
              isDelete
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {isDelete ? 'Xoá' : 'Lưu'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
