import type { User } from '@supabase/supabase-js';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useRef, useState } from 'react';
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
  spawnNextOccurrenceIfNeeded,
} from './utils/recurrence';
import {
  initialSyncOnSignIn,
  pushLocalToSupabase,
} from './utils/supabaseSync';
import { getTodayStr } from './utils/tasklog';

export function App() {
  const [activeView, setActiveView] = useState<NavView>({ kind: 'today' });
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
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

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(() => isSupabaseConfigured);
  const [syncing, setSyncing] = useState(false);
  const syncInitializedRef = useRef(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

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

  const tasks = useLiveQuery(() => db.tasks.toArray(), [], []);
  const timePlans = useLiveQuery(() => db.timePlans.toArray(), [], []);
  const timeLogs = useLiveQuery(() => db.timeLogs.toArray(), [], []);
  const links = useLiveQuery(() => db.links.toArray(), [], []);
  const appSettings = useLiveQuery(() => db.settings.get('app-settings'), []);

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
      async (_event, session) => {
        const user = session?.user ?? null;
        setAuthUser(user);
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

  // Tự động đồng bộ mỗi khi dữ liệu local thay đổi (debounce 1.2s)
  useEffect(() => {
    if (!authUser || !syncInitializedRef.current) return;
    const timer = window.setTimeout(() => {
      void syncNow();
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authUser, allProjects, tasks, timePlans, timeLogs, links, syncNow]);

  // Keyboard shortcuts: N (new task), L (log time), P (plan time), / (search)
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
          searchInputRef.current.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeView, selectedTaskId, authUser]);

  const handleToggleTaskStatus = async (task: Task, nextStatus: TaskStatus) => {
    await db.tasks.update(task.id, {
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });

    // Khi hoàn thành task lặp lại, tự động sinh kỳ tiếp theo (và chuyển kế hoạch sau sang kỳ mới)
    if (task.status !== 'DONE' && nextStatus === 'DONE') {
      await spawnNextOccurrenceIfNeeded(task);

      if (!task.recurrenceGroupId) {
        const today = getTodayStr();
        const futurePlans = timePlans.filter(
          (p) => p.taskId === task.id && p.planDate > today,
        );
        if (futurePlans.length > 0) {
          const ok = window.confirm(
            `Task "${task.title}" có ${futurePlans.length} kế hoạch giờ trong tương lai. Bạn có muốn xoá các kế hoạch đó không?`,
          );
          if (ok) {
            await db.timePlans.bulkDelete(futurePlans.map((p) => p.id));
          }
        }
      }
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
    tasks.find((t) => t.id === selectedTaskId) ?? null;
  const selectedProject = selectedTask
    ? allProjects.find((p) => p.id === selectedTask.projectId)
    : undefined;

  const renderMainContent = () => {
    if (activeView.kind === 'week') {
      return (
        <WeekView
          projects={allProjects}
          tasks={tasks}
          timePlans={timePlans}
          timeLogs={timeLogs}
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
          onSignOut={async () => {
            if (supabase) await supabase.auth.signOut();
          }}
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
          tasks={tasks}
          timeLogs={timeLogs}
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
        />
      );
    }

    return (
      <TodayView
        projects={allProjects}
        tasks={tasks}
        timePlans={timePlans}
        timeLogs={timeLogs}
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
      <div className="h-screen w-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Đang kiểm tra đăng nhập...
      </div>
    );
  }

  if (isSupabaseConfigured && !authUser) {
    return <LoginPage />;
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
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
        onSignOut={async () => {
          if (supabase) await supabase.auth.signOut();
        }}
      />

      <main className="flex-1 overflow-y-auto p-6 min-w-0">
        <div className="max-w-4xl mx-auto">{renderMainContent()}</div>
      </main>

      <TaskDetailPanel
        task={selectedTask}
        project={selectedProject}
        taskLinks={
          selectedTask
            ? links.filter(
                (l) => l.ownerType === 'TASK' && l.ownerId === selectedTask.id,
              )
            : []
        }
        projectLinks={
          selectedTask
            ? links.filter(
                (l) =>
                  l.ownerType === 'PROJECT' &&
                  l.ownerId === selectedTask.projectId,
              )
            : []
        }
        logs={
          selectedTask
            ? timeLogs.filter((l) => l.taskId === selectedTask.id)
            : []
        }
        allLogs={timeLogs}
        plans={
          selectedTask
            ? timePlans.filter((p) => p.taskId === selectedTask.id)
            : []
        }
        onClose={() => setSelectedTaskId(null)}
        onEditTask={(t) => {
          setEditingTask(t);
          setTaskModalOpen(true);
        }}
        onChangeStatus={(t, st) => void handleToggleTaskStatus(t, st)}
        onOpenLogModal={openLogModal}
        onOpenPlanModal={openPlanModal}
      />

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
        tasks={tasks}
        projects={allProjects}
        defaultTaskId={logModalConfig.taskId}
        defaultWorkDate={logModalConfig.workDate}
        defaultHours={logModalConfig.hours}
        planId={logModalConfig.planId}
        editingLog={logModalConfig.editingLog}
        onClose={() => setLogModalOpen(false)}
      />

      <TimePlanModal
        open={planModalOpen}
        tasks={tasks}
        projects={allProjects}
        defaultTaskId={planModalConfig.taskId}
        defaultPlanDate={planModalConfig.defaultPlanDate}
        editingPlan={planModalConfig.editingPlan}
        onClose={() => setPlanModalOpen(false)}
      />
    </div>
  );
}

export default App;
