'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  ListChecks,
  LoaderCircle,
  Search,
  UsersRound,
} from 'lucide-react';
import { getMyMonthlyHistory } from '@/lib/actions/history-actions';
import { formatLocalDate, formatStoredTime, getLocalDateParts } from '@/lib/time-utils';

type MonthlyHistory = Awaited<ReturnType<typeof getMyMonthlyHistory>>;

function dateKey(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function dateFromKey(key: string) {
  return new Date(`${key}T12:00:00.000+05:30`);
}

function shiftMonth(year: number, month: number, amount: number) {
  const date = new Date(Date.UTC(year, month - 1 + amount, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

function getLogArchiveDate(log: NonNullable<MonthlyHistory>['logs'][number], year: number, month: number) {
  const submissionDate = getLocalDateParts(log.createdAt);
  return submissionDate.year === year && submissionDate.month === month
    ? submissionDate.dateStr
    : getLocalDateParts(log.date).dateStr;
}

export default function MyHistoryTab() {
  const today = getLocalDateParts(new Date());
  const [month, setMonth] = useState({ year: today.year, month: today.month });
  const [selectedDate, setSelectedDate] = useState<string | null>(today.dateStr);
  const [history, setHistory] = useState<MonthlyHistory | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let active = true;

    getMyMonthlyHistory(month.year, month.month)
      .then((data) => {
        if (!active) return;
        setHistory(data);
        setSelectedDate((current) => {
          const logDates = data.logs.map((log) => getLogArchiveDate(log, month.year, month.month));
          const meetingDates = data.meetings.map((meeting) => getLocalDateParts(meeting.date).dateStr);
          const activityDates = [...logDates, ...meetingDates];
          if (current && logDates.includes(current)) return current;
          if (current && meetingDates.includes(current) && logDates.length === 0) return current;

          // On the initial load, today is already selected. If there is no
          // log today, open the latest submission first. If this month has no
          // logs, fall back to the latest meeting instead of opening blank.
          const latestLogDate = [...logDates].sort().at(-1);
          if (latestLogDate) return latestLogDate;
          const latestActivityDate = activityDates.sort().at(-1);
          if (latestActivityDate) return latestActivityDate;

          const monthPrefix = `${month.year}-${String(month.month).padStart(2, '0')}`;
          return current?.startsWith(monthPrefix) ? current : null;
        });
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load your history.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [month.year, month.month]);

  const logsBySubmissionDay = useMemo(() => {
    const grouped = new Map<string, NonNullable<MonthlyHistory>['logs']>();
    for (const log of history?.logs ?? []) {
      const key = getLogArchiveDate(log, month.year, month.month);
      grouped.set(key, [...(grouped.get(key) ?? []), log]);
    }
    return grouped;
  }, [history?.logs, month.year, month.month]);

  const meetingsByDay = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const meeting of history?.meetings ?? []) {
      const key = getLocalDateParts(meeting.date).dateStr;
      grouped.set(key, (grouped.get(key) ?? 0) + 1);
    }
    return grouped;
  }, [history?.meetings]);

  const firstWeekday = new Date(Date.UTC(month.year, month.month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(month.year, month.month, 0)).getUTCDate();
  const calendarCells = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  const monthLabel = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Colombo',
  }).format(new Date(`${month.year}-${String(month.month).padStart(2, '0')}-01T12:00:00+05:30`));

  const selectedLogs = (selectedDate ? logsBySubmissionDay.get(selectedDate) ?? [] : []).filter((log) => {
    const query = searchQuery.trim().toLowerCase();
    return !query || log.summary.toLowerCase().includes(query) || (log.blockers ?? '').toLowerCase().includes(query);
  });
  const selectedMeetings = (history?.meetings ?? []).filter(
    (meeting) => selectedDate && getLocalDateParts(meeting.date).dateStr === selectedDate,
  );
  const previousMonth = shiftMonth(month.year, month.month, -1);
  const nextMonth = shiftMonth(month.year, month.month, 1);
  const currentMonthKey = `${today.year}-${String(today.month).padStart(2, '0')}`;
  const selectedMonthKey = `${month.year}-${String(month.month).padStart(2, '0')}`;

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-24">
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-400">Personal archive</p>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">My History</h2>
            <p className="mt-1 text-sm text-slate-500">Browse your submitted work notes and review each month.</p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800/70">
            <button
              type="button"
              onClick={() => { setError(null); setHistory(null); setIsLoading(true); setSelectedDate(null); setMonth(previousMonth); }}
              className="rounded-xl p-2 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700"
              aria-label="Previous month"
            ><ChevronLeft className="h-4 w-4" /></button>
            <span className="min-w-32 text-center text-sm font-bold text-slate-800 dark:text-slate-100">{monthLabel}</span>
            <button
              type="button"
              onClick={() => { setError(null); setHistory(null); setIsLoading(true); setSelectedDate(null); setMonth(nextMonth); }}
              disabled={selectedMonthKey >= currentMonthKey}
              className="rounded-xl p-2 text-slate-600 hover:bg-white disabled:cursor-not-allowed disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-700"
              aria-label="Next month"
            ><ChevronRight className="h-4 w-4" /></button>
          </div>
          {selectedMonthKey !== currentMonthKey && (
            <button
              type="button"
              onClick={() => { setError(null); setHistory(null); setIsLoading(true); setMonth({ year: today.year, month: today.month }); setSelectedDate(today.dateStr); }}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >This month</button>
          )}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 dark:border-blue-900/50 dark:bg-blue-950/30">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-300"><FileText className="h-4 w-4" />Submitted logs</div>
            <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{isLoading ? '—' : history?.logs.length ?? 0}</p>
            <p className="mt-1 text-[11px] text-slate-500">Submission date, with older work dates included</p>
          </div>
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><ListChecks className="h-4 w-4" />Tasks completed</div>
            <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
              {isLoading || history?.completedTaskCount === null
                ? '—'
                : `${history?.taskHistoryAvailability === 'partial' ? '≥' : ''}${history?.completedTaskCount ?? 0}`}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {history?.taskHistoryAvailability === 'unavailable'
                ? 'Earlier task history unavailable'
                : history?.taskHistoryAvailability === 'partial'
                  ? 'Tracking began during this month'
                  : history?.taskHistoryAvailability === 'not-started'
                    ? 'Tracking begins with your first task change'
                    : 'Completion events in this month'}
            </p>
          </div>
          <div className="rounded-2xl border border-violet-100 bg-violet-50/70 p-4 dark:border-violet-900/50 dark:bg-violet-950/30">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-700 dark:text-violet-300"><UsersRound className="h-4 w-4" />Meetings</div>
            <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{isLoading ? '—' : history?.meetings.length ?? 0}</p>
            <p className="mt-1 text-[11px] text-slate-500">Logged during this month</p>
          </div>
        </div>
      </section>

      {error && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{error}</div>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Submission calendar</h3>
              <p className="mt-1 text-[11px] text-slate-500">Blue marks a submitted log; violet marks a meeting.</p>
            </div>
            {isLoading && <LoaderCircle className="h-4 w-4 animate-spin text-blue-500" />}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
              <div key={day} className="py-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">{day}</div>
            ))}
            {calendarCells.map((day, index) => {
              if (day === null) return <div key={`blank-${index}`} className="min-h-12" />;
              const key = dateKey(month.year, month.month, day);
              const logCount = logsBySubmissionDay.get(key)?.length ?? 0;
              const meetingCount = meetingsByDay.get(key) ?? 0;
              const selected = selectedDate === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDate(key)}
                  aria-label={`${monthLabel.split(' ')[0]} ${day}${logCount ? `, ${logCount} submitted logs` : ''}${meetingCount ? `, ${meetingCount} meetings` : ''}`}
                  aria-pressed={selected}
                  className={`flex min-h-12 flex-col items-center justify-center rounded-xl border text-xs font-semibold transition-colors ${selected ? 'border-blue-600 bg-blue-600 text-white shadow-sm' : 'border-transparent text-slate-700 hover:border-slate-200 hover:bg-slate-50 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-slate-800'}`}
                >
                  <span>{day}</span>
                  <span className="mt-1 flex h-1.5 items-center gap-1">
                    {logCount > 0 && <span className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-white' : 'bg-blue-500'}`} />}
                    {meetingCount > 0 && <span className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-blue-200' : 'bg-violet-500'}`} />}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800">
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-blue-500" />Submitted logs</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-violet-500" />Meetings</span>
          </div>
        </section>

        <section className="min-h-80 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">Selected day</p>
              <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
              {selectedDate ? formatLocalDate(dateFromKey(selectedDate), { weekday: 'long', month: 'long', day: 'numeric' }) : 'Choose a day'}
              </h3>
            </div>
            <div className="relative w-full sm:w-48">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search this day"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-400 dark:border-slate-700 dark:bg-slate-800"
                aria-label="Search selected day logs"
              />
            </div>
          </div>

          {isLoading ? (
            <div className="flex h-48 items-center justify-center gap-2 text-xs text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" />Loading this month…</div>
          ) : (
            <div className="mt-4 space-y-3">
              {selectedLogs.map((log) => (
                <article key={log.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-slate-500">
                    <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />Submitted {formatLocalDate(log.createdAt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
                    <span>Work date: {formatLocalDate(log.date, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-100">{log.summary}</p>
                  {log.blockers && <p className="mt-3 rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300"><strong>Blocker:</strong> {log.blockers}</p>}
                </article>
              ))}
              {selectedMeetings.length > 0 && (
                <div className="rounded-2xl border border-violet-100 bg-violet-50/50 p-4 dark:border-violet-900/40 dark:bg-violet-950/20">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">Meetings</p>
                  {selectedMeetings.map((meeting) => <div key={meeting.id} className="py-1 text-xs text-slate-700 dark:text-slate-200">{meeting.title} <span className="text-slate-500">· {formatStoredTime(meeting.startTime)}–{formatStoredTime(meeting.endTime)}</span></div>)}
                </div>
              )}
              {selectedLogs.length === 0 && selectedMeetings.length === 0 && (
                <div className="flex min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 px-4 text-center dark:border-slate-700">
                  <CalendarDays className="mb-2 h-5 w-5 text-slate-400" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{searchQuery ? 'No matching logs for this day' : 'Nothing recorded for this day'}</p>
                  <p className="mt-1 text-xs text-slate-500">Choose another marked date or move to an earlier month.</p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
