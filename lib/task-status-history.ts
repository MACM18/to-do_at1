import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';

type TaskStatusSnapshot = {
  id: string;
  userId: string;
  title: string;
  status: string;
};

async function writeStatusChange(
  tx: Prisma.TransactionClient,
  previous: TaskStatusSnapshot | null,
  next: TaskStatusSnapshot,
) {
  if (previous?.status === next.status) return;

  await tx.taskStatusHistory.create({
    data: {
      taskId: next.id,
      userId: next.userId,
      taskTitle: next.title,
      status: next.status,
    },
  });
}

export async function createTaskWithStatusHistory(data: Prisma.TaskUncheckedCreateInput) {
  return prisma.$transaction(async (tx) => {
    const task = await tx.task.create({ data, include: { subtasks: true } });
    await writeStatusChange(tx, null, task);
    return task;
  });
}

export async function updateTaskWithStatusHistory(
  taskId: string,
  data: Prisma.TaskUpdateInput | Prisma.TaskUncheckedUpdateInput,
  beforeUpdate?: (tx: Prisma.TransactionClient) => Promise<void>,
) {
  return prisma.$transaction(async (tx) => {
    const previous = await tx.task.findUnique({ where: { id: taskId } });
    if (!previous) throw new Error('Task not found');

    if (beforeUpdate) await beforeUpdate(tx);

    const task = await tx.task.update({
      where: { id: taskId },
      data,
      include: { subtasks: true },
    });
    await writeStatusChange(tx, previous, task);
    return task;
  });
}
