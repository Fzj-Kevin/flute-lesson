import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { WEEKDAY_CN, formatDuration, weekStart } from '../lib/datetime';
import { playChime } from '../lib/bell';
import type { Lesson, LessonType, Schedule } from '../types';

const TYPES: Array<{ value: LessonType; label: string }> = [
  { value: 'flute', label: '长笛课' },
  { value: 'theory', label: '乐理课' },
  { value: 'other', label: '其他' },
];

export default function Lessons() {
  const { user, isTeacher } = useAuth();
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const load = useCallback(async () => {
    try {
      const start = weekStart();
      const end = new Date(new Date(start).getTime() + 6 * 86400000)
        .toISOString()
        .slice(0, 10);
      const [s, l] = await Promise.all([
        api.lessons.schedules.list(),
        api.lessons.list(start, end),
      ]);
      setSchedules(s);
      setLessons(l);
    } catch {
      // 忽略
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function generateWeek() {
    try {
      const created = await api.lessons.generateWeek();
      playChime();
      await load();
      alert(
        created.length
          ? `已生成本周的 ${created.length} 节课`
          : '本周的课都已经在列表里了',
      );
    } catch (e: any) {
      alert(e?.message ?? '生成失败');
    }
  }

  async function removeSchedule(id: string) {
    if (!confirm('确定删除这条课表安排？')) return;
    await api.lessons.schedules.remove(id);
    load();
  }

  const byWeekday = (d: number) =>
    schedules.filter((s) => s.weekday === d).sort((a, b) =>
      a.startTime.localeCompare(b.startTime),
    );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink-100">课表</h1>
          <p className="mt-1 text-sm text-ink-500">
            每周三 10:00 长笛课，周五 10:00 乐理课
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={generateWeek} className="btn-ghost">
            生成本周课程
          </button>
          <button onClick={() => setShowAdd(true)} className="btn-primary">
            添加安排
          </button>
        </div>
      </header>

      {/* 每周安排 */}
      <section className="card overflow-hidden">
        <div className="grid grid-cols-7 divide-x divide-ink-800">
          {WEEKDAY_CN.map((name, day) => {
            const items = byWeekday(day);
            const isWeekend = day === 0 || day === 6;
            return (
              <div
                key={day}
                className={`min-h-[180px] p-3 ${isWeekend ? 'bg-ink-900/30' : ''}`}
              >
                <div className="mb-3 text-center">
                  <div
                    className={`text-xs font-medium ${
                      isWeekend ? 'text-ink-600' : 'text-ink-300'
                    }`}
                  >
                    {name}
                  </div>
                </div>
                <div className="space-y-2">
                  {items.map((s) => (
                    <div
                      key={s.id}
                      className={`group rounded-lg border p-2 transition ${
                        s.type === 'theory'
                          ? 'border-violet-500/30 bg-violet-500/10'
                          : 'border-brass-500/30 bg-brass-500/10'
                      }`}
                    >
                      <div className="text-[11px] font-medium text-ink-200">
                        {s.startTime}
                      </div>
                      <div className="text-[11px] text-ink-500">
                        {s.endTime}
                      </div>
                      <div className="mt-1 text-[11px] text-ink-400">
                        {s.type === 'theory' ? '乐理' : '长笛'}
                      </div>
                      {isTeacher && (
                        <button
                          onClick={() => removeSchedule(s.id)}
                          className="mt-1 hidden text-[10px] text-rose-400/70 hover:text-rose-400 group-hover:block"
                        >
                          删除
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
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
            本周还没有课程记录，点「生成本周课程」按课表自动创建。
          </div>
        ) : (
          <div className="card divide-y divide-ink-800">
            {lessons.map((l) => (
              <LessonRow key={l.id} lesson={l} onChanged={load} />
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
  onChanged,
}: {
  lesson: Lesson;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [content, setContent] = useState(lesson.content);
  const [homework, setHomework] = useState(lesson.homework);

  async function act(kind: 'start' | 'end') {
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

  async function save() {
    await api.lessons.update(lesson.id, { content, homework });
    onChanged();
  }

  return (
    <div className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-24 shrink-0 text-sm tabular-nums text-ink-300">
          {lesson.date.slice(5)}
        </div>
        <div className="w-28 shrink-0 text-sm tabular-nums text-ink-400">
          {lesson.plannedStart}–{lesson.plannedEnd}
        </div>
        <span
          className={`chip shrink-0 ${
            lesson.type === 'theory'
              ? 'bg-violet-500/15 text-violet-400'
              : 'bg-brass-500/15 text-brass-300'
          }`}
        >
          {lesson.type === 'theory' ? '乐理课' : '长笛课'}
        </span>

        {lesson.status === 'completed' ? (
          <span className="chip bg-mint-500/15 text-mint-400">
            {formatDuration(lesson.durationMinutes)}
          </span>
        ) : lesson.status === 'in_progress' ? (
          <span className="chip bg-rose-500/15 text-rose-400">上课中</span>
        ) : null}

        <div className="flex-1" />

        <div className="flex gap-2">
          {lesson.status === 'planned' && (
            <button
              onClick={() => act('start')}
              disabled={busy}
              className="btn-subtle px-3 py-1.5 text-xs"
            >
              开始
            </button>
          )}
          {lesson.status === 'in_progress' && (
            <button
              onClick={() => act('end')}
              disabled={busy}
              className="btn-subtle px-3 py-1.5 text-xs"
            >
              下课
            </button>
          )}
          <button
            onClick={() => setExpanded((v) => !v)}
            className="btn-subtle px-3 py-1.5 text-xs"
          >
            {expanded ? '收起' : '记录'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 space-y-3 rounded-xl bg-ink-900/50 p-3">
          <div>
            <label className="label">课堂内容</label>
            <textarea
              className="input min-h-[70px] resize-y"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="今天练了什么"
            />
          </div>
          <div>
            <label className="label">课后作业</label>
            <textarea
              className="input min-h-[70px] resize-y"
              value={homework}
              onChange={(e) => setHomework(e.target.value)}
              placeholder="布置的练习"
            />
          </div>
          <button onClick={save} className="btn-primary px-3 py-1.5 text-xs">
            保存
          </button>
        </div>
      )}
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
