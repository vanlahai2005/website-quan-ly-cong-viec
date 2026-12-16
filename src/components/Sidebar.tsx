import {
  BarChart3,
  CalendarCheck2,
  CalendarDays,
  Cloud,
  FolderKanban,
  LogOut,
  Moon,
  Plus,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { Project } from '../types/models';

export type NavView =
  | { kind: 'today' }
  | { kind: 'week' }
  | { kind: 'stats' }
  | { kind: 'settings' }
  | { kind: 'project'; projectId: string };

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  projects: Project[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onAddProject: () => void;
  userEmail?: string | null;
  syncing?: boolean;
  onSignOut: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({
  activeView,
  onSelectView,
  projects,
  theme,
  onToggleTheme,
  onAddProject,
  userEmail,
  syncing,
  onSignOut,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const navBtnClass = (isActive: boolean) =>
    `w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
      isActive
        ? 'bg-blue-600/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
    }`;

  const handleNav = (view: NavView) => {
    onSelectView(view);
    onCloseMobile?.();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 md:hidden"
          onClick={onCloseMobile}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 md:bg-slate-50/70 md:dark:bg-slate-900/70 flex flex-col h-full transition-transform duration-200 md:static md:translate-x-0 ${
          mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        }`}
      >
        <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
              T
            </div>
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100 leading-none">
                TaskLog
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                v1.0 · Cá nhân
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleTheme}
              title={
                theme === 'light'
                  ? 'Chuyển sang chế độ tối'
                  : 'Chuyển sang chế độ sáng'
              }
              aria-label={
                theme === 'light'
                  ? 'Chuyển sang chế độ tối'
                  : 'Chuyển sang chế độ sáng'
              }
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'light' ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4" />
              )}
            </button>
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Đóng thanh bên"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-slate-800 md:hidden cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <nav className="p-3 space-y-1">
          <button
            type="button"
            onClick={() => handleNav({ kind: 'today' })}
            className={navBtnClass(activeView.kind === 'today')}
          >
            <CalendarCheck2 className="w-4 h-4" />
            <span>Hôm nay</span>
          </button>
          <button
            type="button"
            onClick={() => handleNav({ kind: 'week' })}
            className={navBtnClass(activeView.kind === 'week')}
          >
            <CalendarDays className="w-4 h-4" />
            <span>Lịch tuần</span>
          </button>
          <button
            type="button"
            onClick={() => handleNav({ kind: 'stats' })}
            className={navBtnClass(activeView.kind === 'stats')}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Thống kê</span>
          </button>
        </nav>

        <div className="px-4 pt-3 pb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Dự án / Môn học
          </span>
          <button
            type="button"
            onClick={() => {
              onAddProject();
              onCloseMobile?.();
            }}
            title="Thêm dự án / môn học"
            className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 space-y-1">
          {projects.length === 0 ? (
            <div className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400 rounded-lg border border-dashed border-slate-200 dark:border-slate-800">
              Chưa có dự án / môn học nào.
            </div>
          ) : (
            projects.map((project) => {
              const isActive =
                activeView.kind === 'project' &&
                activeView.projectId === project.id;
              return (
                <button
                  key={project.id}
                  type="button"
                  title={project.name}
                  onClick={() =>
                    handleNav({ kind: 'project', projectId: project.id })
                  }
                  className={navBtnClass(isActive)}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: project.color }}
                  />
                  <span className="truncate flex-1 text-left">
                    {project.name}
                  </span>
                  <FolderKanban className="w-3.5 h-3.5 opacity-40 shrink-0" />
                </button>
              );
            })
          )}
        </div>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
          {userEmail && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-2 min-w-0">
                <Cloud className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="truncate font-medium">
                  {syncing
                    ? 'Đang đồng bộ...'
                    : userEmail.endsWith('@tasklog.local')
                      ? userEmail.replace(/@tasklog\.local$/, '')
                      : userEmail}
                </span>
              </span>
              <button
                type="button"
                onClick={onSignOut}
                title="Đăng xuất"
                aria-label="Đăng xuất"
                className="p-1 rounded text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => handleNav({ kind: 'settings' })}
            className={navBtnClass(activeView.kind === 'settings')}
          >
            <Settings className="w-4 h-4" />
            <span>Cài đặt</span>
          </button>
        </div>
      </aside>
    </>
  );
}
