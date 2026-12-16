import type { User } from '@supabase/supabase-js';
import { useLiveQuery } from 'dexie-react-hooks';
import { Menu, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmModal } from './components/ConfirmModal';
import { LoginPage } from './components/LoginPage';
import { ProjectModal } from './components/ProjectModal';
import { ProjectView } from './components/ProjectView';
import { SettingsView } from './components/SettingsView';
import { Sidebar, type NavView } from './components/Sidebar';
import { StatsView } from './components/StatsView';
import { TaskDetailPanel } from './components/TaskDetailPanel';
import { TaskModal } from './components/TaskModal';
import { TimeLogModal } from './components/TimeLogModal';
import { TimePlanModal } from './components/TimePlanModal';
import { Toast, type ToastState } from './components/Toast';
import { TodayView } from './components/TodayView';
import { WeekView } from './components/WeekView';
import { db } from './db/database';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type {
  Project,
  Task,
  TaskStatus,
  TimeLog,
  TimePlan,
} from './types/models';
import {
  deduplicateFutureRecurringTasks,
  revertNextOccurrenceOnUncomplete,
  spawnNextOccurrenceIfNeeded,
} from './utils/recurrence';
import {
  clearLocalUserData,
  initialSyncOnSignIn,
  pushLocalToSupabase,
} from './utils/supabaseSync';
import { getTodayStr, newId } from './utils/tasklog';

export function App() {
  const [activeView, setActiveView] = useState<NavView>({ kind: 'today' });
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return localStorage.getItem('tasklog-theme') === 'dark' ? 'dark' : 'light';
  });

  // Modals state
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskModalDefaultProjectId, setTaskModalDefaultProjectId] =
    useState<string | undefined>(undefined);

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logModalConfig, setLogModalConfig] = useState<{
    taskId?: string;
    workDate?: string;
    hours?: number;
    planId?: string;
    editingLog?: TimeLog | null;
  }>({});

  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planModalConfig, setPlanModalConfig] = useState<{
    taskId?: string;
    defaultPlanDate?: string;
    editingPlan?: TimePlan | null;
  }>({});

  const [futurePlansConfirm, setFuturePlansConfirm] = useState<{
    taskTitle: string;
    planIds: string[];
  } | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(() => isSupabaseConfigured);
  const [syncing, setSyncing] = useState(false);
  const syncInitializedRef = useRef(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const notify = useCallback((next: Omit<ToastState, 'id'>) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = newId('toast');
    setToast({ ...next, id });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 5000);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('tasklog-theme', theme);
  }, [theme]);

  useEffect(() => {
    void deduplicateFutureRecurringTasks();
  }, []);

  const allProjects = useLiveQuery(() => db.projects.toArray(), [], []);
  const activeProjects = allProjects.filter((p) => !p.archived);
  const archivedProjects = allProjects.filter((p) => p.archived);
  const activeProjectIds = new Set(activeProjects.map((p) => p.id));

  const tasks = useLiveQuery(() => db.tasks.toArray(), [], []);
  const timePlans = useLiveQuery(() => db.timePlans.toArray(), [], []);
  const timeLogs = useLiveQuery(() => db.timeLogs.toArray(), [], []);
  const links = useLiveQuery(() => db.links.toArray(), [], []);
  const appSettings = useLiveQuery(() => db.settings.get('app-settings'), []);

  // Lọc dữ liệu thuộc các dự án đang hoạt động (không bị Lưu trữ)
  const activeTasks = tasks.filter((t) => activeProjectIds.has(t.projectId));
  const activeTaskIds = new Set(activeTasks.map((t) => t.id));
  const activeTimePlans = timePlans.filter((p) => activeTaskIds.has(p.taskId));
  const activeTimeLogs = timeLogs.filter((l) => activeTaskIds.has(l.taskId));

  // Đóng panel chi tiết nếu task đang chọn thuộc dự án vừa bị lưu trữ
  useEffect(() => {
    if (selectedTaskId && !activeTaskIds.has(selectedTaskId)) {
      setSelectedTaskId(null);
    }
  }, [selectedTaskId, activeTaskIds]);

  // Supabase Auth listener + initial sync
  useEffect(() => {
    if (!supabase) {
      setAuthChecking(false);
      return;
    }
    void supabase.auth.getSession().then(async ({ data }) => {
      const user = data.session?.user ?? null;
      setAuthUser(user);
      setAuthChecking(false);
      if (user) {
        setSyncing(true);
        try {
          await initialSyncOnSignIn(user.id);
        } finally {
          setSyncing(false);
          syncInitializedRef.current = true;
        }
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        const user = session?.user ?? null;
        setAuthUser(user);
        if (event === 'SIGNED_OUT') {
          syncInitializedRef.current = false;
          setSelectedTaskId(null);
          setActiveView({ kind: 'today' });
          await clearLocalUserData();
          return;
        }
        if (user) {
          setSyncing(true);
          try {
            await initialSyncOnSignIn(user.id);
          } finally {
            setSyncing(false);
            syncInitializedRef.current = true;
          }
        } else {
          syncInitializedRef.current = false;
        }
      },
    );

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const syncNow = useCallback(async () => {
    if (!authUser) return;
    setSyncing(true);
    try {
      await pushLocalToSupabase(authUser.id);
    } finally {
      setSyncing(false);
    }
  }, [authUser]);

  const handleSignOut = useCallback(async () => {
    if (authUser && syncInitializedRef.current) {
      await syncNow();
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
  }, [authUser, syncNow]);

  // Tự động đồng bộ mỗi khi dữ liệu local thay đổi (debounce 1.2s)
  useEffect(() => {
    if (!authUser || !syncInitializedRef.current) return;
    const timer = window.setTimeout(() => {
      void syncNow();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authUser, allProjects, tasks, timePlans, timeLogs, links, syncNow]);

  // Phím tắt toàn cục (capture phase để không lọt ký tự '/' vào ô tìm kiếm)
  useEffect(() => {
    if (isSupabaseConfigured && !authUser) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'n') {
        e.preventDefault();
        setEditingTask(null);
        setTaskModalDefaultProjectId(
          activeView.kind === 'project' ? activeView.projectId : undefined,
        );
        setTaskModalOpen(true);
      } else if (key === 'l') {
        e.preventDefault();
        setLogModalConfig({ taskId: selectedTaskId ?? undefined });
        setLogModalOpen(true);
      } else if (key === 'p') {
        e.preventDefault();
        setPlanModalConfig({ taskId: selectedTaskId ?? undefined });
        setPlanModalOpen(true);
      } else if (e.key === '/') {
        if (searchInputRef.current) {
          e.preventDefault();
          e.stopPropagation();
          const input = searchInputRef.current;
          window.requestAnimationFrame(() => input.focus());
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [activeView, selectedTaskId, authUser]);

  const handleToggleTaskStatus = async (task: Task, nextStatus: TaskStatus) => {
    await db.tasks.update(task.id, {
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });

    if (task.status !== 'DONE' && nextStatus === 'DONE') {
      await spawnNextOccurrenceIfNeeded(task);

      if (!task.recurrenceGroupId) {
        const today = getTodayStr();
        const futurePlans = timePlans.filter(
          (p) => p.taskId === task.id && p.planDate > today,
        );
        if (futurePlans.length > 0) {
          setFuturePlansConfirm({
            taskTitle: task.title,
            planIds: futurePlans.map((p) => p.id),
          });
        }
      }
    } else if (task.status === 'DONE' && nextStatus !== 'DONE') {
      await revertNextOccurrenceOnUncomplete(task);
    }
  };

  const openNewTaskModal = (projectId?: string) => {
    setEditingTask(null);
    setTaskModalDefaultProjectId(projectId);
    setTaskModalOpen(true);
  };

  const openLogModal = (
    taskId?: string,
    options?: {
      workDate?: string;
      hours?: number;
      planId?: string;
      editingLog?: TimeLog;
    },
  ) => {
    setLogModalConfig({
      taskId: taskId ?? selectedTaskId ?? undefined,
      workDate: options?.workDate,
      hours: options?.hours,
      planId: options?.planId,
      editingLog: options?.editingLog ?? null,
    });
    setLogModalOpen(true);
  };

  const openPlanModal = (
    taskId?: string,
    options?: { defaultPlanDate?: string; editingPlan?: TimePlan },
  ) => {
    setPlanModalConfig({
      taskId: taskId ?? selectedTaskId ?? undefined,
      defaultPlanDate: options?.defaultPlanDate,
      editingPlan: options?.editingPlan ?? null,
    });
    setPlanModalOpen(true);
  };

  const selectedTask: Task | null =
    activeTasks.find((t) => t.id === selectedTaskId) ?? null;
  const selectedProject = selectedTask
    ? activeProjects.find((p) => p.id === selectedTask.projectId)
    : undefined;

  const renderMainContent = () => {
    if (activeView.kind === 'week') {
      return (
        <WeekView
          projects={activeProjects}
          tasks={activeTasks}
          timePlans={activeTimePlans}
          timeLogs={activeTimeLogs}
          onSelectTask={setSelectedTaskId}
          onOpenPlanModal={openPlanModal}
          onOpenLogModal={openLogModal}
        />
      );
    }

    if (activeView.kind === 'stats') {
      return (
        <StatsView
          projects={allProjects}
          tasks={tasks}
          timeLogs={timeLogs}
          timePlans={timePlans}
          onSelectTask={setSelectedTaskId}
        />
      );
    }

    if (activeView.kind === 'settings') {
      return (
        <SettingsView
          theme={theme}
          onToggleTheme={() =>
            setTheme((t) => (t === 'light' ? 'dark' : 'light'))
          }
          settings={appSettings}
          archivedProjects={archivedProjects}
          hasAnyProjects={allProjects.length > 0}
          userEmail={authUser?.email}
          syncing={syncing}
          onOpenAuth={() => {}}
          onSyncNow={syncNow}
          onSignOut={handleSignOut}
        />
      );
    }

    if (activeView.kind === 'project') {
      const project = activeProjects.find(
        (p) => p.id === activeView.projectId,
      );
      if (!project) {
        return (
          <div className="p-6 text-sm text-slate-500">
            Dự án / môn học không tồn tại hoặc đã được lưu trữ.
          </div>
        );
      }
      return (
        <ProjectView
          project={project}
          tasks={activeTasks}
          timeLogs={activeTimeLogs}
          projectLinks={links.filter(
            (l) => l.ownerType === 'PROJECT' && l.ownerId === project.id,
          )}
          selectedTaskId={selectedTaskId}
          searchInputRef={searchInputRef}
          onSelectTask={setSelectedTaskId}
          onToggleTaskStatus={(t, st) => void handleToggleTaskStatus(t, st)}
          onOpenNewTask={(projId) => openNewTaskModal(projId)}
          onEditProject={(proj) => {
            setEditingProject(proj);
            setProjectModalOpen(true);
          }}
          onProjectRemoved={() => setActiveView({ kind: 'today' })}
          onNotify={notify}
        />
      );
    }

    return (
      <TodayView
        projects={activeProjects}
        tasks={activeTasks}
        timePlans={activeTimePlans}
        timeLogs={activeTimeLogs}
        selectedTaskId={selectedTaskId}
        onSelectTask={setSelectedTaskId}
        onToggleTaskStatus={(t, st) => void handleToggleTaskStatus(t, st)}
        onOpenNewTask={() => openNewTaskModal()}
        onOpenLogModal={openLogModal}
        onOpenPlanModal={openPlanModal}
      />
    );
  };

  if (authChecking) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Đang kiểm tra đăng nhập...
      </div>
    );
  }

  if (isSupabaseConfigured && !authUser) {
    return <LoginPage />;
  }

  const containerMaxWidth =
    activeView.kind === 'week' ? 'max-w-7xl' : 'max-w-5xl';

  return (
    <div className="h-screen w-full overflow-hidden flex flex-col md:flex-row bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="md:hidden shrink-0 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-white dark:bg-slate-950">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Mở menu điều hướng"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
              T
            </div>
            <span className="font-semibold text-sm">TaskLog</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            openNewTaskModal(
              activeView.kind === 'project' ? activeView.projectId : undefined,
            )
          }
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Task
        </button>
      </header>

      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        projects={activeProjects}
        theme={theme}
        onToggleTheme={() =>
          setTheme((t) => (t === 'light' ? 'dark' : 'light'))
        }
        onAddProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
        userEmail={authUser?.email}
        syncing={syncing}
        onSignOut={() => void handleSignOut()}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 min-w-0">
        <div className={`${containerMaxWidth} mx-auto`}>
          {renderMainContent()}
        </div>
      </main>

      {selectedTask && (
        <TaskDetailPanel
          task={selectedTask}
          project={selectedProject}
          taskLinks={links.filter(
            (l) => l.ownerType === 'TASK' && l.ownerId === selectedTask.id,
          )}
          projectLinks={links.filter(
            (l) =>
              l.ownerType === 'PROJECT' &&
              l.ownerId === selectedTask.projectId,
          )}
          logs={activeTimeLogs.filter((l) => l.taskId === selectedTask.id)}
          allLogs={activeTimeLogs}
          plans={activeTimePlans.filter((p) => p.taskId === selectedTask.id)}
          onClose={() => setSelectedTaskId(null)}
          onEditTask={(t) => {
            setEditingTask(t);
            setTaskModalOpen(true);
          }}
          onChangeStatus={(t, st) => void handleToggleTaskStatus(t, st)}
          onOpenLogModal={openLogModal}
          onOpenPlanModal={openPlanModal}
          onNotify={notify}
        />
      )}

      <ProjectModal
        open={projectModalOpen}
        editingProject={editingProject}
        onClose={() => setProjectModalOpen(false)}
        onSaved={(projectId) => setActiveView({ kind: 'project', projectId })}
      />

      <TaskModal
        open={taskModalOpen}
        projects={activeProjects}
        defaultProjectId={taskModalDefaultProjectId}
        editingTask={editingTask}
        onClose={() => setTaskModalOpen(false)}
        onSaved={(taskId) => setSelectedTaskId(taskId)}
      />

      <TimeLogModal
        open={logModalOpen}
        tasks={activeTasks}
        projects={activeProjects}
        defaultTaskId={logModalConfig.taskId}
        defaultWorkDate={logModalConfig.workDate}
        defaultHours={logModalConfig.hours}
        planId={logModalConfig.planId}
        editingLog={logModalConfig.editingLog}
        onClose={() => setLogModalOpen(false)}
      />

      <TimePlanModal
        open={planModalOpen}
        tasks={activeTasks}
        projects={activeProjects}
        defaultTaskId={planModalConfig.taskId}
        defaultPlanDate={planModalConfig.defaultPlanDate}
        editingPlan={planModalConfig.editingPlan}
        onClose={() => setPlanModalOpen(false)}
      />

      <ConfirmModal
        open={futurePlansConfirm !== null}
        title="Xoá kế hoạch tương lai?"
        message={`Task "${futurePlansConfirm?.taskTitle ?? ''}" có ${futurePlansConfirm?.planIds.length ?? 0} kế hoạch giờ trong tương lai. Bạn có muốn xoá các kế hoạch đó không?`}
        confirmLabel="Xoá kế hoạch"
        cancelLabel="Giữ lại"
        danger
        onCancel={() => setFuturePlansConfirm(null)}
        onConfirm={async () => {
          if (futurePlansConfirm?.planIds.length) {
            await db.timePlans.bulkDelete(futurePlansConfirm.planIds);
          }
          setFuturePlansConfirm(null);
        }}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default App;
