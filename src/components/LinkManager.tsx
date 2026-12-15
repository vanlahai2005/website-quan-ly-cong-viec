import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { db } from '../db/database';
import type { LinkOwnerType, ResourceLink } from '../types/models';
import { isValidHttpUrl, newId } from '../utils/tasklog';
import type { ToastState } from './Toast';

interface LinkManagerProps {
  ownerType: LinkOwnerType;
  ownerId: string;
  links: ResourceLink[];
  titleLabel?: string;
  onNotify?: (toast: Omit<ToastState, 'id'>) => void;
}

export function LinkManager({
  ownerType,
  ownerId,
  links,
  titleLabel,
  onNotify,
}: LinkManagerProps) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Vui lòng nhập tên hiển thị cho link.');
      return;
    }
    if (!isValidHttpUrl(url)) {
      setError('Đường dẫn phải bắt đầu bằng http:// hoặc https://');
      return;
    }
    await db.links.add({
      id: newId('link'),
      ownerType,
      ownerId,
      title: title.trim(),
      url: url.trim(),
      createdAt: new Date().toISOString(),
    });
    setTitle('');
    setUrl('');
    setError('');
    setAdding(false);
  };

  const handleDelete = async (link: ResourceLink) => {
    await db.links.delete(link.id);
    onNotify?.({
      message: `Đã xoá link "${link.title}"`,
      onUndo: async () => {
        await db.links.put(link);
      },
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        {titleLabel && (
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {titleLabel}
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            setAdding((v) => !v);
            setError('');
          }}
          className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Thêm link
        </button>
      </div>

      {adding && (
        <form
          noValidate
          onSubmit={(e) => void handleAdd(e)}
          className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 space-y-2"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError('');
            }}
            placeholder="Tên hiển thị (vd: Slide chương 3)"
            className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <input
            type="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError('');
            }}
            placeholder="https://..."
            className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          {error && <p className="text-[11px] text-red-500">{error}</p>}
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setError('');
              }}
              className="px-2 py-1 text-xs rounded-md text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              Huỷ
            </button>
            <button
              type="submit"
              className="px-2.5 py-1 text-xs rounded-md bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
            >
              Lưu link
            </button>
          </div>
        </form>
      )}

      {links.length === 0 ? (
        <p className="text-xs text-slate-400">Chưa có link nào.</p>
      ) : (
        <ul className="space-y-1">
          {links.map((link) => (
            <li
              key={link.id}
              className="flex items-start justify-between gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-50 dark:bg-slate-900 group"
            >
              <a
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-start gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline min-w-0 flex-1 break-words [overflow-wrap:anywhere]"
              >
                <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                  {link.title}
                </span>
                <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" />
              </a>
              <button
                type="button"
                onClick={() => void handleDelete(link)}
                title="Xoá link"
                aria-label={`Xoá link ${link.title}`}
                className="p-1 text-slate-400 hover:text-red-500 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
