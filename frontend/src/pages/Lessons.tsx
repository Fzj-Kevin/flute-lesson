import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  WEEKDAY_CN,
  addDays,
  daysBetween,
  formatDuration,
  lessonTypeLabel,
  monthDay,
  todayString,
  weekStartSunday,
} from '../lib/datetime';
import { playChime } from '../lib/bell';
import type { Lesson, LessonType, Schedule } from '../types';

const TYPES: Array<{ value: LessonType; label: string }> = [
  { value: 'flute', label: '长笛课' },
  { value: 'theory', label: '乐理课' },
];

export default function Lessons() {
  const { isTeacher } = useAuth();
  const navigate = useNavigate();
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [weekStartDate, setWeekStartDate] = useState(weekStartSunday());
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const isCurrentWeek = weekStartDate === weekStartSunday();
  const weekDays = useMemo(
    () => daysBetween(weekStartDate, addDays(weekStartDate, 6)),
    [weekStartDate],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const end = addDays(weekStartDate, 6);
      const [s, l] = await Promise.all([
        api.lessons.schedules.list(),
        api.lessons.list(weekStartDate, end),
      ]);
      setSchedules(s);
      setLessons(l);
    } catch {
      // 忽略
    } finally {
      setLoading(false);
    }
  }, [weekStartDate]);

  useEffect(() => {
    load();
  }, [load]);

  async function generateWeek() {
    try {
      const created = await api.lessons.generateWeek(weekStartDate);
      playChime();
      await load();
      alert(
        created.length
          ? `已生成 ${created.length} 节课`
          : '这一周的课都已经在列表里了',
      );
    } catch (e: any) {
      alert(e?.message ?? '生成失败');
    }
  }

  const byWeekday = (d: number) =>
    schedules.filter((s) => s.weekday === d).sort((a, b) =>
      a.startTime.localeCompare(b.startTime),
    );

  const lessonsOfDay = (date: string) =>
    lessons.filter((l) => l.date === date && l.status !== 'cancelled');

  /* ---------- 周切换 ---------- */
  function shiftWeek(delta: number) {
    setWeekStartDate((d) => addDays(d, delta * 7));
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink-100">课表</h1>
          <p className="mt-1 text-sm text-ink-500">
            周三 10:00 长笛课 · 周五 10:15 乐理课
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={generateWeek} className="btn-ghost">
            生成本周课程
          </button>
          <button
            disabled
            title="暂不可用"
            className="btn-primary cursor-not-allowed opacity-40"
          >
            添加安排
          </button>
        </div>
      </header>

      {/* 周切换 */}
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => shiftWeek(-1)} className="btn-ghost px-3 py-1.5 text-xs">
          ← 上一周
        </button>
        <div className="flex flex-col items-center">
          <button
            onClick={() => setWeekStartDate(weekStartSunday())}
            className={`text-sm font-medium ${
              isCurrentWeek ? 'text-brass-300' : 'text-ink-300 hover:text-brass-300'
            }`}
          >
            本周
          </button>
          <div className="text-[11px] text-ink-500">
            {monthDay(weekStartDate)} – {monthDay(addDays(weekStartDate, 6))}
          </div>
        </div>
        <button onClick={() => shiftWeek(1)} className="btn-ghost px-3 py-1.5 text-xs">
          下一周 →
        </button>
      </div>

      {/* 每周安排（可横向滚动） */}
      <section className="card overflow-hidden">
        {/* 表头上方：有课的三角形（一节课一个，在表格之外） */}
        <div className="overflow-x-auto">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-7 divide-x divide-ink-800 border-b border-ink-800/60">
              {WEEKDAY_CN.map((name, day) => {
                const count = byWeekday(day).length;
                return (
                  <div
                    key={day}
                    className="flex h-5 items-center justify-center gap-0.5"
                    title={count ? `${name}有 ${count} 节课` : ''}
                  >
                    {Array.from({ length: count }).map((_, i) => (
                      <span
                        key={i}
                        className="text-[10px] leading-none text-brass-400"
                      >
                        ▼
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-7 divide-x divide-ink-800">
              {WEEKDAY_CN.map((name, day) => {
                const date = weekDays[day];
                const items = byWeekday(day);
                const dayLessons = lessonsOfDay(date);
                const isToday = date === todayString();
                const isWeekend = day === 0 || day === 6;
                return (
                  <div
                    key={day}
                    className={`min-h-[170px] p-3 ${
                      isWeekend ? 'bg-ink-900/30' : ''
                    } ${isToday ? 'bg-brass-500/5' : ''}`}
                  >
                    <div className="mb-3 text-center">
                      <div
                        className={`text-xs font-medium ${
                          isToday
                            ? 'text-brass-300'
                            : isWeekend
                              ? 'text-ink-600'
                              : 'text-ink-300'
                        }`}
                      >
                        {name}
                      </div>
                      <div className="mt-0.5 text-[10px] text-ink-500">
                        {monthDay(date)}
                      </div>
                    </div>
                    <div className="space-y-2">
                      {items.map((s) => (
                        <div
                          key={s.id}
                          className={`rounded-lg border p-2 transition ${
                            s.type === 'theory'
                              ? 'border-violet-500/30 bg-violet-500/10'
                              : 'border-brass-500/30 bg-brass-500/10'
                          }`}
                        >
                          <div className="whitespace-nowrap text-[11px] font-medium text-ink-200">
                            {s.startTime} - {s.endTime}
                          </div>
                          <div className="mt-1 text-center text-[11px] text-ink-400">
                            {s.type === 'theory' ? '乐理' : '长笛'}
                          </div>
                        </div>
                      ))}
                      {dayLessons.length > 0 && (
                        <div className="text-center text-[10px] text-ink-500">
                          {dayLessons.length} 节课程记录
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 本周课程记录 */}
      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wider text-ink-400">
          本周课程
        </h2>
        {loading ? (
          <div className="card px-4 py-10 text-center text-sm text-ink-600">
            载入中…
          </div>
        ) : lessons.length === 0 ? (
          <div className="card px-4 py-10 text-center text-sm text-ink-600">
            这一周还没有课程记录，点「生成本周课程」按课表自动创建。
          </div>
        ) : (
          <div className="card divide-y divide-ink-800">
            {lessons.map((l) => (
              <LessonRow
                key={l.id}
                lesson={l}
                isTeacher={isTeacher}
                onChanged={load}
                onReview={() => navigate(`/reviews?lessonId=${l.id}`)}
                onAssignments={() => navigate(`/assignments?lessonId=${l.id}`)}
              />
            ))}
          </div>
        )}
      </section>

      {showAdd && (
        <AddSchedule
          onClose={() => setShowAdd(false)}
          onSaved={() => {
            setShowAdd(false);
            load();
          }}
        />
      )}
    </div>
  );
}

/* ============================================================
   单条课程
   ============================================================ */

function LessonRow({
  lesson,
  isTeacher,
  onChanged,
  onReview,
  onAssignments,
}: {
  lesson: Lesson;
  isTeacher: boolean;
  onChanged: () => void;
  onReview: () => void;
  onAssignments: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function act(kind: 'start' | 'end') {
    if (kind === 'start' && isTeacher && !confirm('确定开始上课？')) return;
    setBusy(true);
    try {
      if (kind === 'start') await api.lessons.start(lesson.id);
      else await api.lessons.end(lesson.id);
      playChime();
      onChanged();
    } catch {
      // 忽略
    } finally {
      setBusy(false);
    }
  }

  async function mark(attendance: 'attended' | 'missed') {
    setBusy(true);
    try {
      await api.lessons.attendance(lesson.id, attendance);
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function removeLesson() {
    if (!confirm('确定删除这节课？')) return;
    setBusy(true);
    try {
      await api.lessons.remove(lesson.id);
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  // 已过期（结束时间已过）且没点过开始/结束，也没标记
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const isPast =
    lesson.date < todayString() ||
    (lesson.date === todayString() &&
      nowMinutes >
        Number(lesson.plannedEnd.split(':')[0]) * 60 +
          Number(lesson.plannedEnd.split(':')[1]));
  const needsMark =
    isPast &&
    (lesson.status === 'planned' || lesson.status === 'in_progress') &&
    !lesson.attendance;

  const statusChip = () => {
    if (lesson.status === 'completed') {
      return (
        <span className="chip shrink-0 bg-mint-500/15 px-2 py-0.5 text-[11px] text-mint-400">
          已上课 · {formatDuration(lesson.durationMinutes)}
        </span>
      );
    }
    if (lesson.status === 'cancelled' || lesson.attendance === 'missed') {
      return (
        <span className="chip shrink-0 bg-ink-700/50 px-2 py-0.5 text-[11px] text-ink-400">
          未上课
        </span>
      );
    }
    if (lesson.status === 'in_progress') {
      return (
        <span className="chip shrink-0 bg-rose-500/15 px-2 py-0.5 text-[11px] text-rose-400">
          上课中
        </span>
      );
    }
    return null;
  };

  return (
    <div className="group px-4 py-3">
      <div className="flex flex-nowrap items-center gap-3">
        <div className="w-20 shrink-0 text-sm tabular-nums text-ink-300">
          {lesson.date.slice(5)}
        </div>
        <div className="w-24 shrink-0 whitespace-nowrap text-sm tabular-nums text-ink-400">
          {lesson.plannedStart}–{lesson.plannedEnd}
        </div>
        <span
          className={`chip shrink-0 ${
            lesson.type === 'theory'
              ? 'bg-violet-500/15 text-violet-400'
              : 'bg-brass-500/15 text-brass-300'
          }`}
        >
              {lessonTypeLabel(lesson.type)}
        </span>

        {statusChip()}

        <div className="flex-1" />

        <div className="flex shrink-0 flex-nowrap gap-2">
          {needsMark ? (
            <>
              <button
                onClick={() => mark('attended')}
                disabled={busy}
                className="btn-subtle whitespace-nowrap px-2.5 py-1.5 text-xs"
              >
                已上课
              </button>
              <button
                onClick={() => mark('missed')}
                disabled={busy}
                className="btn-subtle whitespace-nowrap px-2.5 py-1.5 text-xs"
              >
                未上课
              </button>
            </>
          ) : (
            <>
              {isTeacher && lesson.status === 'planned' && !isPast && (
                <button
                  onClick={() => act('start')}
                  disabled={busy}
                  className="btn-subtle whitespace-nowrap px-3 py-1.5 text-xs"
                >
                  开始
                </button>
              )}
              {isTeacher && lesson.status === 'in_progress' && (
                <button
                  onClick={() => act('end')}
                  disabled={busy}
                  className="btn-subtle whitespace-nowrap px-3 py-1.5 text-xs"
                >
                  下课
                </button>
              )}
            </>
          )}
          <button
            onClick={onReview}
            className="btn-subtle whitespace-nowrap px-3 py-1.5 text-xs"
          >
            {isTeacher ? '记录' : '课堂评语'}
          </button>
          <button
            onClick={onAssignments}
            className="btn-subtle whitespace-nowrap px-3 py-1.5 text-xs"
          >
            作业 →
          </button>
          {isTeacher && (
            <button
              onClick={removeLesson}
              disabled={busy}
              title="删除这节课"
              className="btn-subtle w-7 justify-center px-0 py-1.5 text-xs text-rose-400 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/15"
            >
              ✕
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   添加课表
   ============================================================ */

function AddSchedule({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const [weekday, setWeekday] = useState(3);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [type, setType] = useState<LessonType>('flute');
  const [location, setLocation] = useState('琴房');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setBusy(true);
    setError('');
    try {
      await api.lessons.schedules.create({
        weekday,
        startTime,
        endTime,
        type,
        location,
      });
      onSaved();
    } catch (e: any) {
      setError(e?.message ?? '保存失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="card w-full max-w-md p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-4 text-lg font-semibold text-ink-100">
          添加上课安排
        </h2>

        <div className="space-y-4">
          <div>
            <label className="label">星期</label>
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAY_CN.map((name, day) => (
                <button
                  key={day}
                  onClick={() => setWeekday(day)}
                  className={`rounded-lg py-2 text-xs transition ${
                    weekday === day
                      ? 'bg-brass-500 text-ink-950'
                      : 'bg-ink-800 text-ink-400 hover:bg-ink-700'
                  }`}
                >
                  {name[1]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">开始</label>
              <input
                type="time"
                className="input"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div>
              <label className="label">结束</label>
              <input
                type="time"
                className="input"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label">类型</label>
            <div className="flex gap-2">
              {TYPES.map((t) => (
                <button
                  key={t.value}
                  onClick={() => setType(t.value)}
                  className={`flex-1 rounded-lg py-2 text-xs transition ${
                    type === t.value
                      ? 'bg-brass-500 text-ink-950'
                      : 'bg-ink-800 text-ink-400 hover:bg-ink-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">地点</label>
            <input
              className="input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-400">
              {error}
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onClose} className="btn-ghost">
            取消
          </button>
          <button onClick={save} disabled={busy} className="btn-primary">
            {busy ? '保存中…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  );
}
