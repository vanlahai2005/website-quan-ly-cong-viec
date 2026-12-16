import { differenceInDays } from 'date-fns';
import {
  ArchiveRestore,
  Cloud,
  Database,
  Download,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { db } from '../db/database';
import { seedSampleData } from '../db/seed';
import { isSupabaseConfigured } from '../lib/supabase';
import type { AppSettings, Project } from '../types/models';
import { exportBackupFile, importBackupFile } from '../utils/backup';
import { ConfirmModal } from './ConfirmModal';

interface SettingsViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  settings?: AppSettings;
  archivedProjects: Project[];
  hasAnyProjects: boolean;
  userEmail?: string | null;
  syncing?: boolean;
  onOpenAuth: () => void;
  onSyncNow: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsView({
  theme,
  onToggleTheme,
  settings,
  archivedProjects,
  hasAnyProjects,
  userEmail,
  syncing,
  onOpenAuth,
  onSyncNow,
  onSignOut,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImportFile, setPendingImportFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const daysSinceBackup = settings?.lastBackupAt
    ? differenceInDays(new Date(), new Date(settings.lastBackupAt))
    : null;

  const needsBackupReminder =
    hasAnyProjects && (daysSinceBackup === null || daysSinceBackup >= 7);

  const handleExport = async () => {
    setError('');
    const filename = await exportBackupFile();
    setMessage(`Đã xuất file sao lưu: ${filename}`);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPendingImportFile(file);
  };

  const handleConfirmImport = async () => {
    const file = pendingImportFile;
    setPendingImportFile(null);
    if (!file) return;

    try {
      setError('');
      await importBackupFile(file);
      setMessage('Đã khôi phục dữ liệu từ file sao lưu thành công.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể đọc file sao lưu.',
      );
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
        Cài đặt &amp; Sao lưu
      </h1>

      <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Cloud className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Đồng bộ đám mây Supabase
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {!isSupabaseConfigured
                ? 'Chưa cấu hình kết nối Supabase.'
                : userEmail
                  ? `Đang đăng nhập: ${userEmail.endsWith('@tasklog.local') ? userEmail.replace(/@tasklog\.local$/, '') : userEmail}`
                  : 'Đăng nhập để đồng bộ dữ liệu lên đám mây.'}
            </p>
          </div>
          {isSupabaseConfigured && (
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {userEmail ? (
                <>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void onSyncNow()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
                    />
                    {syncing ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Đăng xuất
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 cursor-pointer"
                >
                  Đăng nhập
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {needsBackupReminder && (
        <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200">
          {daysSinceBackup === null
            ? 'Bạn chưa xuất file sao lưu lần nào. Hãy sao lưu định kỳ để tránh mất dữ liệu trình duyệt.'
            : `Đã ${daysSinceBackup} ngày kể từ lần sao lưu gần nhất. Bạn nên xuất file sao lưu mới.`}
        </div>
      )}

      <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Sao lưu &amp; Khôi phục dữ liệu
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Dữ liệu được lưu cục bộ trong trình duyệt và đồng bộ khi đăng nhập. Xuất file JSON để sao lưu hoặc chuyển sang máy khác.
        </p>
        {settings?.lastBackupAt && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Lần sao lưu gần nhất:{' '}
            <strong>
              {new Date(settings.lastBackupAt).toLocaleString('vi-VN')}
            </strong>
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Xuất file sao lưu (.json)
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Nhập từ file sao lưu
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {message && (
          <p className="text-xs text-emerald-600 dark:text-emerald-400">
            {message}
          </p>
        )}
        {error && <p className="text-xs text-red-500">{error}</p>}
      </section>

      <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Giao diện hiển thị
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Đang dùng chế độ: {theme === 'light' ? 'Sáng' : 'Tối'}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer w-fit"
        >
          {theme === 'light' ? (
            <>
              <Moon className="w-4 h-4" />
              Chế độ tối
            </>
          ) : (
            <>
              <Sun className="w-4 h-4" />
              Chế độ sáng
            </>
          )}
        </button>
      </section>

      {archivedProjects.length > 0 && (
        <section className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Dự án / Môn học đã lưu trữ ({archivedProjects.length})
          </h2>
          <ul className="space-y-2">
            {archivedProjects.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 text-xs"
              >
                <span className="flex items-center gap-2 font-medium min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="truncate">{p.name}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void db.projects.update(p.id, { archived: false })}
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                >
                  <ArchiveRestore className="w-3.5 h-3.5" />
                  Khôi phục
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!hasAnyProjects && (
        <section className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chưa có dữ liệu nào. Bạn có thể nạp dữ liệu mẫu để trải nghiệm nhanh.
          </p>
          <button
            type="button"
            onClick={() => void seedSampleData()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            Nạp dữ liệu mẫu
          </button>
        </section>
      )}

      <ConfirmModal
        open={pendingImportFile !== null}
        title="Ghi đè dữ liệu hiện tại?"
        message="Nhập dữ liệu từ file sẽ GHI ĐÈ toàn bộ dữ liệu hiện tại trên trình duyệt. Bạn có chắc chắn muốn tiếp tục?"
        confirmLabel="Khôi phục dữ liệu"
        danger
        onCancel={() => setPendingImportFile(null)}
        onConfirm={() => void handleConfirmImport()}
      />
    </div>
  );
}
