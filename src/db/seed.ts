import { format, addDays } from 'date-fns';
import { db } from './database';

export async function seedSampleData(): Promise<void> {
  const existing = await db.projects.count();
  if (existing > 0) return;

  const now = new Date().toISOString();
  const today = format(new Date(), 'yyyy-MM-dd');
  const tomorrow = format(addDays(new Date(), 1), 'yyyy-MM-dd');
  const threeDaysLater = format(addDays(new Date(), 3), 'yyyy-MM-dd');

  const projects = [
    {
      id: 'proj-vimo',
      name: 'Kinh tế Vĩ mô',
      type: 'SUBJECT' as const,
      color: '#3b82f6',
      description: 'Môn học kỳ 1',
      archived: false,
      createdAt: now,
    },
    {
      id: 'proj-toan',
      name: 'Toán cao cấp',
      type: 'SUBJECT' as const,
      color: '#10b981',
      description: 'Giải tích & Đại số tuyến tính',
      archived: false,
      createdAt: now,
    },
    {
      id: 'proj-freelance',
      name: 'Freelance A',
      type: 'PROJECT' as const,
      color: '#8b5cf6',
      description: 'Landing page khách hàng',
      archived: false,
      createdAt: now,
    },
  ];

  const tasks = [
    {
      id: 'task-1',
      projectId: 'proj-vimo',
      title: 'Ôn chương 3: Chính sách tài khoá',
      priority: 'URGENT' as const,
      status: 'DOING' as const,
      dueDate: threeDaysLater,
      estimateHours: 8,
      note: 'Tập trung phần mô hình IS-LM và bài tập cuối chương.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'task-2',
      projectId: 'proj-toan',
      title: 'Làm bài tập tích phân bội',
      priority: 'HIGH' as const,
      status: 'TODO' as const,
      dueDate: tomorrow,
      estimateHours: 3,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'task-3',
      projectId: 'proj-freelance',
      title: 'Hoàn thiện giao diện trang chủ',
      priority: 'MEDIUM' as const,
      status: 'DOING' as const,
      dueDate: threeDaysLater,
      estimateHours: 5,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const timePlans = [
    {
      id: 'plan-1',
      taskId: 'task-1',
      planDate: today,
      hours: 2,
      createdAt: now,
    },
    {
      id: 'plan-2',
      taskId: 'task-3',
      planDate: today,
      hours: 2,
      createdAt: now,
    },
  ];

  const timeLogs = [
    {
      id: 'log-1',
      taskId: 'task-1',
      workDate: today,
      hours: 1.5,
      note: 'Đọc lý thuyết chương 3',
      createdAt: now,
    },
    {
      id: 'log-2',
      taskId: 'task-3',
      workDate: today,
      hours: 1,
      note: 'Dựng phần header & hero',
      createdAt: now,
    },
  ];

  const links = [
    {
      id: 'link-1',
      ownerType: 'PROJECT' as const,
      ownerId: 'proj-vimo',
      title: 'Giáo trình Kinh tế Vĩ mô (Drive)',
      url: 'https://drive.google.com',
      createdAt: now,
    },
    {
      id: 'link-2',
      ownerType: 'TASK' as const,
      ownerId: 'task-1',
      title: 'Slide chương 3',
      url: 'https://docs.google.com',
      createdAt: now,
    },
  ];

  await db.transaction(
    'rw',
    [db.projects, db.tasks, db.timePlans, db.timeLogs, db.links],
    async () => {
      await db.projects.bulkAdd(projects);
      await db.tasks.bulkAdd(tasks);
      await db.timePlans.bulkAdd(timePlans);
      await db.timeLogs.bulkAdd(timeLogs);
      await db.links.bulkAdd(links);
    },
  );
}
