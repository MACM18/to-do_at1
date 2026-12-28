'use server';

import { prisma } from '../prisma';
import { getCurrentUserSession } from './auth-actions';
import { getLocalDateParts, getMonthBounds } from '../time-utils';

export async function getMyMonthlyHistory(year: number, month: number) {
  const sessionUser = await getCurrentUserSession();
  if (!sessionUser) throw new Error('You must be signed in to view your history.');

  if (!Number.isInteger(year) || year < 2000 || year > 2200 || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error('Select a valid month.');
  }

  const { startOfMonth, endOfMonth } = getMonthBounds(year, month);
  const [logs, meetings, completedTaskCount, firstTrackedChange] = await Promise.all([
    prisma.dailyLog.findMany({
      where: {
        userId: sessionUser.id,
        OR: [
          { createdAt: { gte: startOfMonth, lte: endOfMonth } },
          // Keep older/imported records discoverable when their work date is
          // in this month but their submission timestamp is outside it.
          { date: { gte: startOfMonth, lte: endOfMonth } },
        ],
      },
      select: { id: true, summary: true, blockers: true, date: true, createdAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }),
    prisma.meetingLog.findMany({
      where: {
        userId: sessionUser.id,
        date: { gte: startOfMonth, lte: endOfMonth },
      },
      select: { id: true, title: true, date: true, startTime: true, endTime: true },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    }),
    prisma.taskStatusHistory.count({
      where: {
        userId: sessionUser.id,
        status: 'DONE',
        changedAt: { gte: startOfMonth, lte: endOfMonth },
      },
    }),
    prisma.taskStatusHistory.findFirst({
      where: { userId: sessionUser.id },
      select: { changedAt: true },
      orderBy: { changedAt: 'asc' },
    }),
  ]);

  let taskHistoryAvailability: 'not-started' | 'unavailable' | 'partial' | 'complete';
  if (!firstTrackedChange) {
    taskHistoryAvailability = 'not-started';
  } else if (startOfMonth < firstTrackedChange.changedAt) {
    taskHistoryAvailability = 'unavailable';
  } else {
    const firstTrackedMonth = getLocalDateParts(firstTrackedChange.changedAt);
    taskHistoryAvailability =
      firstTrackedMonth.year === year && firstTrackedMonth.month === month
        ? 'partial'
        : 'complete';
  }

  return {
    logs,
    meetings,
    completedTaskCount: taskHistoryAvailability === 'unavailable' || taskHistoryAvailability === 'not-started'
      ? null
      : completedTaskCount,
    taskHistoryAvailability,
    taskHistoryTrackedFrom: firstTrackedChange?.changedAt ?? null,
  };
}
