import { Archive, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { useState, type RefObject } from 'react';
import { db } from '../db/database';
import type {
  Project,
  ResourceLink,
  Task,
  TaskPriority,
  TaskStatus,
  TimeLog,
} from '../types/models';
import { formatHours, sortTasks } from '../utils/tasklog';
import { ConfirmModal } from './ConfirmModal';
import { LinkManager } from './LinkManager';
import { TaskCard } from './TaskCard';
import type { ToastState } from './Toast';

interface ProjectViewProps {
  project: Project;
  tasks: Task[];
  timeLogs: TimeLog[];
  projectLinks: ResourceLink[];
  selectedTaskId: string | null;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSelectTask: (taskId: string) => void;
  onToggleTaskStatus: (task: Task, nextStatus: TaskStatus) => void;
  onOpenNewTask: (projectId: string) => void;
  onEditProject: (project: Project) => void;
  onProjectRemoved: () => void;
  onNotify: (toast: Omit<ToastState, 'id'>) => void;
}

export function ProjectView({
  project,
  tasks,
  timeLogs,
  projectLinks,
  selectedTaskId,
  searchInputRef,
  onSelectTask,
  onToggleTaskStatus,
  onOpenNewTask,
  onEditProject,
  onProjectRemoved,
  onNotify,
}: ProjectViewProps) {
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TaskPriority>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TaskStatus>('ALL');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const projectTasks = tasks.filter((t) => t.projectId === project.id);
  const taskIds = new Set(projectTasks.map((t) => t.id));

  const incompleteCount = projectTasks.filter((t) => t.status !== 'DONE').length;
  const totalEstimate = projectTasks.reduce(
    (sum, t) => sum + (t.estimateHours ?? 0),
    0,
  );
  const totalLogged = timeLogs
    .filter((l) => taskIds.has(l.taskId))
    .reduce((sum, l) => sum + l.hours, 0);

  const loggedByTask = new Map<string, number>();
  for (const log of timeLogs) {
    if (taskIds.has(log.taskId)) {
      loggedByTask.set(log.taskId, (loggedByTask.get(log.taskId) ?? 0) + log.hours);
    }
  }

  const filtered = sortTasks(
    projectTasks.filter((t) => {
      if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!t.title.toLowerCase().includes(q)) return false;
      }
      return true;
    }),
  );

  const handleArchive = async () => {
    const prevArchived = project.archived;
    await db.projects.update(project.id, { archived: !prevArchived });
    onNotify({
      message: !prevArchived
        ? `Đã lưu trữ "${project.name}"`
        : `Đã khôi phục "${project.name}"`,
      onUndo: async () => {
        await db.projects.update(project.id, { archived: prevArchived });
      },
    });
    onProjectRemoved();
  };

  const handleConfirmDelete = async () => {
    setDeleteConfirmOpen(false);
    await db.transaction(
      'rw',
      [db.projects, db.tasks, db.timePlans, db.timeLogs, db.links],
      async () => {
        const tIds = projectTasks.map((t) => t.id);
        if (tIds.length > 0) {
          await db.timePlans.where('taskId').anyOf(tIds).delete();
          await db.timeLogs.where('taskId').anyOf(tIds).delete();
          await db.links
            .where('ownerId')
            .anyOf(tIds)
            .and((l) => l.ownerType === 'TASK')
            .delete();
          await db.tasks.bulkDelete(tIds);
        }
        await db.links
          .where('[ownerType+ownerId]')
          .equals(['PROJECT', project.id])
          .delete();
        await db.projects.delete(project.id);
      },
    );
    onProjectRemoved();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span
              className="w-3.5 h-3.5 rounded-full shrink-0"
              style={{ backgroundColor: project.color }}
            />
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 break-words [overflow-wrap:anywhere]">
              {project.name}
            </h1>
            <span className="px-2 py-0.5 rounded-md text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">
              {project.type === 'SUBJECT' ? 'Môn học' : 'Dự án'}
            </span>
          </div>
          {project.description && (
            <p className="text-sm text-slate-500 dark:text-slate-400 break-words [overflow-wrap:anywhere]">
              {project.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 pt-1">
            <span>
              Chưa xong: <strong className="text-slate-800 dark:text-slate-200">{incompleteCount}</strong> task
            </span>
            <span>
              Đã làm: <strong className="text-blue-600 dark:text-blue-400">{formatHours(totalLogged)}</strong>
            </span>
            <span>
              Ước lượng: <strong className="text-slate-800 dark:text-slate-200">{formatHours(totalEstimate)}</strong>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenNewTask(project.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Task
          </button>
          <button
            type="button"
            onClick={() => onEditProject(project)}
            title="Sửa dự án / môn học"
            aria-label="Sửa dự án / môn học"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleArchive()}
            title="Lưu trữ"
            aria-label="Lưu trữ dự án / môn học"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Archive className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(true)}
            title="Xoá dự án / môn học"
            aria-label="Xoá dự án / môn học"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
        <LinkManager
          ownerType="PROJECT"
          ownerId={project.id}
          links={projectLinks}
          titleLabel={`Link tài liệu chung của ${project.type === 'SUBJECT' ? 'môn học' : 'dự án'}`}
          onNotify={onNotify}
        />
      </div>

      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-0 sm:min-w-52">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm task... (phím /)"
            className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
          <select
            aria-label="Lọc theo mức ưu tiên"
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as 'ALL' | TaskPriority)
            }
            className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Mọi mức ưu tiên</option>
            <option value="URGENT">Khẩn cấp</option>
            <option value="HIGH">Cao</option>
            <option value="MEDIUM">Trung bình</option>
            <option value="LOW">Thấp</option>
          </select>

          <select
            aria-label="Lọc theo trạng thái"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | TaskStatus)
            }
            className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="TODO">Chưa làm</option>
            <option value="DOING">Đang làm</option>
            <option value="DONE">Hoàn thành</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-sm text-slate-500 dark:text-slate-400">
          Không có task nào phù hợp. Bấm <strong>+ Task</strong> để thêm đầu việc mới.
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              project={project}
              loggedHours={loggedByTask.get(task.id) ?? 0}
              selected={task.id === selectedTaskId}
              onSelect={onSelectTask}
              onToggleStatus={onToggleTaskStatus}
            />
          ))}
        </div>
      )}

      <ConfirmModal
        open={deleteConfirmOpen}
        title="Xoá dự án / môn học"
        message={`Bạn có chắc muốn XOÁ "${project.name}"?\nToàn bộ task, kế hoạch giờ và nhật ký giờ bên trong sẽ bị xoá vĩnh viễn. (Khuyên dùng "Lưu trữ" thay cho xoá.)`}
        confirmLabel="Xoá vĩnh viễn"
        danger
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
