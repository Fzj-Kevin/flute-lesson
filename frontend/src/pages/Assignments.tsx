import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  addDays,
  friendlyDate,
  lessonTypeLabel,
  monthDay,
  todayString,
  weekStartSunday,
} from '../lib/datetime';
import { playChime } from '../lib/bell';
import type { Assignment, Lesson, PracticeLog } from '../types';

export default function Assignments() {
  const { isTeacher } = useAuth();
  const [params, setParams] = useSearchParams();  const lessonId = params.get('lessonId');

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [logs, setLogs] = useState<PracticeLog[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [weekStartDate, setWeekStartDate] = useState(weekStartSunday());
  const [loading, setLoading] = useState(true);
  const practiceRef = useRef<HTMLDivElement>(null);

  const weekEnd = addDays(weekStartDate, 6);
  const isCurrentWeek = weekStartDate === weekStartSunday();
  // 首次加载才显示「载入中…」；切周时保留旧内容，避免列表高度跳动
  const firstLoadDone = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, p, l] = await Promise.all([
        api.assignments.list(),
        api.assignments.practiceList(weekStartDate, weekEnd),
        api.lessons.list(weekStartDate, weekEnd),
      ]);
      setAssignments(a);
      setLogs(p);
      setLessons(l);
    } catch {
      // 忽略
    } finally {
      firstLoadDone.current = true;
      setLoading(false);
    }
  }, [weekStartDate, weekEnd]);

  useEffect(() => {
    load();
  }, [load]);

  // 从仪表盘点进来（?focus=practice）时，滚动到练习记录处（只滚一次）
  const scrolledRef = useRef(false);
  useEffect(() => {
    if (scrolledRef.current) return;
    if (params.get('focus') !== 'practice') return;
    scrolledRef.current = true;
    // 内容可能分批渲染/字体加载导致位置偏移，多次校准，用即时滚动避免被打断
    const timers: ReturnType<typeof setTimeout>[] = [];
    [0, 120, 350, 700].forEach((delay) =>
      timers.push(
        setTimeout(() => {
          practiceRef.current?.scrollIntoView({
            behavior: 'auto',
            block: 'start',
          });
        }, delay),
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [params]);

  // 本周每天的练习合计
  const minutesByDay = useMemo(() => {
    const map: Record<string, number> = {};
    for (const log of logs) {
      map[log.date] = (map[log.date] ?? 0) + log.minutes;
    }
    return map;
  }, [logs]);

  const totalMinutes = logs.reduce((s, l) => s + l.minutes, 0);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStartDate, i));

  // 从「新作业」提示进来：未确认的作业置顶，一条条列出
  const focusIds = (params.get('assignmentIds') ?? params.get('assignmentId') ?? '')
    .split(',')
    .filter(Boolean);
  const pinned = focusIds
    .map((id) => assignments.find((a) => a.id === id))
    .filter((a): a is Assignment => !!a && !a.seenByStudent);
  const pinnedIds = new Set(pinned.map((a) => a.id));
  const sortedAssignments = pinned.length
    ? [
        ...assignments.filter((a) => !pinnedIds.has(a.id)),
        ...assignments.filter((a) => pinnedIds.has(a.id)),
      ]
    : assignments;

  function dismissPinned(id: string) {
    const next = focusIds.filter((x) => x !== id);
    if (next.length) params.set('assignmentIds', next.join(','));
    else params.delete('assignmentIds');
    params.delete('assignmentId');
    setParams(params, { replace: true });
    load();
  }

  function shiftWeek(delta: number) {
    setWeekStartDate((d) => addDays(d, delta * 7));
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink-100">作业</h1>
          <p className="mt-1 text-sm text-ink-500">
            {isTeacher
              ? '布置作业，查看学生每天的练习情况。'
              : '查看老师布置的作业，记录每天的练习。'}
          </p>
        </div>
      </header>

      {/* 新作业置顶：一条条列出，说明 + 确认收到 */}
      {pinned.length > 0 && (
        <div className="card space-y-3 border-rose-500/40 bg-rose-500/10 p-4">
          <div className="flex items-center gap-2">
            <span className="text-lg">☑</span>
            <span className="text-sm font-medium text-rose-300">
              老师布置了新作业（{pinned.length}）
            </span>
          </div>
          <div className="space-y-3">
            {pinned.map((a) => (
              <div
                key={a.id}
                className="rounded-xl bg-ink-900/40 p-3"
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-ink-100">{a.title}</div>
                    {a.description && (
                      <div className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink-400">
                        {a.description}
                      </div>
                    )}
                    {a.dueDate && (
                      <div className="mt-1 text-[11px] text-ink-600">
                        截止 {friendlyDate(a.dueDate)}
                      </div>
                    )}
                  </div>
                  <SeenButton id={a.id} onSeen={() => dismissPinned(a.id)} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {isTeacher && <TeacherAssignForm lessonId={lessonId} onCreated={load} />}

      {/* 练习情况汇总 */}
      <section className="rounded-2xl border border-ink-700/40 bg-ink-850/40 p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium uppercase tracking-wider text-ink-400">
            本周练习情况
          </h2>
          <span className="text-xs text-ink-500">
            合计 {totalMinutes} 分钟
          </span>
        </div>

        <div className="mb-3 flex items-center justify-between gap-2">
          <button
            onClick={() => shiftWeek(-1)}
            className="btn-ghost px-3 py-1.5 text-xs"
          >
            ← 上一周
          </button>
          <div className="flex flex-col items-center">
            <button
              onClick={() => setWeekStartDate(weekStartSunday())}
              className={`text-sm font-medium ${
                isCurrentWeek
                  ? 'text-brass-300'
                  : 'text-ink-300 hover:text-brass-300'
              }`}
            >
              本周
            </button>
            <div className="text-[11px] text-ink-500">
              {monthDay(weekStartDate)} – {monthDay(weekEnd)}
            </div>
          </div>
          <button
            onClick={() => shiftWeek(1)}
            className="btn-ghost px-3 py-1.5 text-xs"
          >
            下一周 →
          </button>
        </div>

        <div className="card overflow-hidden">
          <div className="grid grid-cols-7 divide-x divide-ink-800">
            {days.map((d, i) => {
              const mins = minutesByDay[d] ?? 0;
              const isToday = d === todayString();
              return (
                <div
                  key={d}
                  className={`flex min-h-[84px] flex-col items-center justify-center gap-1 p-2 text-center ${
                    isToday ? 'bg-brass-500/5' : ''
                  }`}
                >
                  <div
                    className={`text-[11px] ${
                      isToday ? 'text-brass-300' : 'text-ink-400'
                    }`}
                  >
                    {['日', '一', '二', '三', '四', '五', '六'][i]}
                  </div>
                  <div
                    className={`text-sm font-semibold tabular-nums ${
                      mins > 0 ? 'text-mint-400' : 'text-ink-600'
                    }`}
                  >
                    {mins > 0 ? `${mins}` : '—'}
                  </div>
                  <div className="text-[10px] text-ink-600">
                    {mins > 0 ? '分钟' : ''}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 练习记录明细 */}
      <div ref={practiceRef} className="scroll-mt-4">
        <PracticeSection
          isTeacher={isTeacher}
          logs={logs}
          assignments={assignments}
          lessons={lessons}
          loading={loading && !firstLoadDone.current}
          onChanged={load}
        />
      </div>

      {/* 作业列表（按课程分类） */}
      <section>
        <h2 className="mb-2 text-sm font-medium uppercase tracking-wider text-ink-400">
          作业列表
        </h2>
        {assignments.length === 0 ? (
          <div className="card px-4 py-10 text-center text-sm text-ink-600">
            还没有作业。
          </div>
        ) : (
          <div className="space-y-4">
            {groupAssignments(sortedAssignments, lessons).map((group) => (
              <AssignmentGroup
                key={group.key}
                group={group}
                isTeacher={isTeacher}
                onChanged={load}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/* ============================================================
   老师布置作业
   ============================================================ */

/** 选出离今天最近的一堂课（优先今天及以后，否则最近的历史课） */
function nearestLesson(lessons: Lesson[]): Lesson {
  const today = todayString();
  return [...lessons].sort((a, b) => {
    const da = Math.abs(dayDistance(a.date, today));
    const db = Math.abs(dayDistance(b.date, today));
    // 距离相同时，未来的课优先
    if (da !== db) return da - db;
    return a.date < today ? 1 : b.date < today ? -1 : 0;
  })[0];
}

/** 两个日期字符串相差的天数 */
function dayDistance(date: string, from: string): number {
  return Math.round((new Date(date).getTime() - new Date(from).getTime()) / 86400000);
}

/** 按课堂类型给练习记录分组（长笛课 / 乐理课 / 未分类） */
function groupLogsByType(
  logs: PracticeLog[],
  lessonTypeByAssignment: Map<string, string>,
) {
  const groups = new Map<
    string,
    { key: string; label: string; items: PracticeLog[] }
  >();
  const add = (key: string, label: string, log: PracticeLog) => {
    if (!groups.has(key)) groups.set(key, { key, label, items: [] });
    groups.get(key)!.items.push(log);
  };
  for (const log of logs) {
    const type = log.assignmentId
      ? lessonTypeByAssignment.get(log.assignmentId)
      : undefined;
    if (type === 'theory') add('theory', '乐理课', log);
    else if (type === 'flute') add('flute', '长笛课', log);
    else add('other', '未分类', log);
  }
  const order = ['flute', 'theory', 'other'];
  return [...groups.values()].sort(
    (a, b) => order.indexOf(a.key) - order.indexOf(b.key),
  );
}

/** 按关联课堂的类型给作业分组 */function groupAssignments(assignments: Assignment[], lessons: Lesson[]) {
  const lessonMap = new Map(lessons.map((l) => [l.id, l]));
  const groups = new Map<string, { key: string; label: string; items: Assignment[] }>();

  for (const a of assignments) {
    const lesson = a.lessonId ? lessonMap.get(a.lessonId) : null;
    let key = 'general';
    let label = '未关联课堂';
    if (lesson) {
      key = lesson.type;
      label = lessonTypeLabel(lesson.type);
    }
    if (!groups.has(key)) groups.set(key, { key, label, items: [] });
    groups.get(key)!.items.push(a);
  }

  // 长笛/乐理在前，未关联课堂在后
  const order = ['flute', 'theory'];
  return [...groups.values()].sort((x, y) => {
    const ix = order.indexOf(x.key);
    const iy = order.indexOf(y.key);
    return (ix === -1 ? 9 : ix) - (iy === -1 ? 9 : iy);
  });
}

function TeacherAssignForm({
  lessonId,
  onCreated,
}: {
  lessonId: string | null;
  onCreated: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [lessonChoice, setLessonChoice] = useState(lessonId ?? '');
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);

  // 载入课程；未指定课堂时默认选中最近的一堂课
  useEffect(() => {
    api.lessons.list().then((ls) => {
      setLessons(ls);
      if (lessonId) {
        setLessonChoice(lessonId);
      } else if (ls.length > 0) {
        setLessonChoice(nearestLesson(ls).id);
      }
    });
  }, [lessonId]);

  // 截止日期随关联课堂联动（课堂日期 + 7 天；未关联则从今天算）
  useEffect(() => {
    const lesson = lessons.find((l) => l.id === lessonChoice);
    const base = lesson?.date ?? todayString();
    setDueDate(addDays(base, 7));
  }, [lessonChoice, lessons]);

  async function submit() {
    if (!title.trim()) return;
    setBusy(true);
    try {
      await api.assignments.create({
        title: title.trim(),
        description: description.trim(),
        dueDate: dueDate || null,
        lessonId: lessonChoice || null,
      });
      playChime();
      setTitle('');
      setDescription('');
      setLessonChoice(lessons.length > 0 ? nearestLesson(lessons).id : '');
      onCreated();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-5">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full cursor-pointer items-center justify-between text-left"
      >
        <h2 className="text-sm font-medium uppercase tracking-wider text-ink-400">
          布置新作业
        </h2>
        <span className="text-xs text-ink-500">
          {open ? '收起' : '展开'}
        </span>
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label">标题</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="比如：C 大调音阶慢练"
              />
            </div>
            <div>
              <label className="label">关联课堂</label>
              <select
                className="input"
                value={lessonChoice}
                onChange={(e) => setLessonChoice(e.target.value)}
              >
                <option value="">不关联</option>
                {lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.date} {l.plannedStart} · {lessonTypeLabel(l.type)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">截止日期（可选）</label>
              <input
                type="date"
                className="input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="label">说明（可选）</label>
            <textarea
              className="input min-h-[140px] resize-y"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="练习要求、速度、注意事项"
            />
          </div>
          <div className="flex justify-end">
            <button
              onClick={submit}
              disabled={busy || !title.trim()}
              className="btn-primary"
            >
              {busy ? '布置中…' : '布置作业'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ============================================================
   作业行
   ============================================================ */

/** 一组作业：超过 3 项时默认只显示前 3 项，可展开/收起 */
function AssignmentGroup({
  group,
  isTeacher,
  onChanged,
}: {
  group: { key: string; label: string; items: Assignment[] };
  isTeacher: boolean;
  onChanged: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const collapsible = group.items.length > 3;
  const shown =
    collapsible && !expanded ? group.items.slice(0, 3) : group.items;

  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2 px-1">
        <span className="text-xs font-medium text-ink-300">{group.label}</span>
        <span className="text-[11px] text-ink-600">
          {group.items.length} 项
        </span>
      </div>
      <div className="card divide-y divide-ink-800">
        {shown.map((a) => (
          <AssignmentRow
            key={a.id}
            assignment={a}
            isTeacher={isTeacher}
            onChanged={onChanged}
          />
        ))}
        {collapsible && (
          <button
            onClick={() => setExpanded((e) => !e)}
            className="w-full px-4 py-2 text-center text-xs text-ink-500 transition hover:bg-ink-800/50 hover:text-ink-300"
          >
            {expanded
              ? '收起'
              : `展开全部（还有 ${group.items.length - 3} 项）`}
          </button>
        )}
      </div>
    </div>
  );
}

function AssignmentRow({
  assignment,
  isTeacher,
  onChanged,
}: {
  assignment: Assignment;
  isTeacher: boolean;
  onChanged: () => void;
}) {
  async function remove() {
    if (!confirm('确定删除这项作业？')) return;
    try {
      await api.assignments.remove(assignment.id);
      onChanged();
    } catch (e: any) {
      alert(e?.message ?? '删除失败');
    }
  }

  const [completing, setCompleting] = useState(false);
  async function completeAssignment() {
    setCompleting(true);
    try {
      await api.assignments.status(assignment.id, 'done');
      playChime();
      onChanged();
      window.dispatchEvent(new Event('assignments:changed'));
    } finally {
      setCompleting(false);
    }
  }

  return (
    <div className="flex flex-wrap items-start gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-sm text-ink-200">{assignment.title}</div>
        {assignment.description && (
          <div className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-ink-400">
            {assignment.description}
          </div>
        )}
        {assignment.dueDate && (
          <div className="mt-1 text-[11px] text-ink-600">
            截止 {friendlyDate(assignment.dueDate)}
          </div>
        )}
      </div>
      {isTeacher ? (
        <div className="flex items-center gap-2">
          <span
            className={`chip ${
              assignment.seenByStudent
                ? 'bg-mint-500/15 text-mint-400'
                : 'bg-ink-700/50 text-ink-400'
            }`}
          >
            {assignment.seenByStudent ? '已查看' : '未查看'}
          </span>
          <button
            onClick={remove}
            className="btn-subtle px-2.5 py-1 text-xs text-rose-400"
          >
            删除
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          {assignment.status === 'done' ? (
            <span className="chip bg-mint-500/15 text-mint-400">已完成</span>
          ) : (
            <button
              onClick={completeAssignment}
              disabled={completing}
              className="btn-subtle px-2.5 py-1 text-xs"
            >
              {completing ? '提交中…' : '标记完成'}
            </button>
          )}
          {assignment.seenByStudent ? (
            <span className="chip bg-mint-500/15 text-mint-400">
              已确认收到
            </span>
          ) : (
            <SeenButton id={assignment.id} onSeen={onChanged} />
          )}
        </div>
      )}
    </div>
  );
}

/** 学生确认收到作业的按钮 */
function SeenButton({ id, onSeen }: { id: string; onSeen: () => void }) {
  const [busy, setBusy] = useState(false);
  async function confirmReceived() {
    setBusy(true);
    try {
      await api.assignments.markSeen(id);
      playChime();
      onSeen();
      window.dispatchEvent(new Event('assignments:seen'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      onClick={confirmReceived}
      disabled={busy}
      className="btn-primary px-3 py-1 text-xs"
    >
      {busy ? '确认中…' : '确认收到'}
    </button>
  );
}

/* ============================================================
   练习记录
   ============================================================ */

function PracticeSection({
  isTeacher,
  logs,
  assignments,
  lessons,
  loading,
  onChanged,
}: {
  isTeacher: boolean;
  logs: PracticeLog[];
  assignments: Assignment[];
  lessons: Lesson[];
  loading: boolean;
  onChanged: () => void;
}) {
  const [date, setDate] = useState(todayString());
  const [minutes, setMinutes] = useState('30');
  const [note, setNote] = useState('');
  const [assignmentId, setAssignmentId] = useState('');
  const [busy, setBusy] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'' | 'flute' | 'theory'>('');

  // 课堂类型筛选：通过练习记录关联的作业 -> 作业关联的课堂来判断类型
  const lessonTypeByAssignment = useMemo(() => {
    const lessonMap = new Map(lessons.map((l) => [l.id, l]));
    const map = new Map<string, string>();
    for (const a of assignments) {
      const lesson = a.lessonId ? lessonMap.get(a.lessonId) : null;
      if (lesson) map.set(a.id, lesson.type);
    }
    return map;
  }, [assignments, lessons]);

  const shown = logs.filter((l) => {
    if (!typeFilter) return true;
    const type = l.assignmentId
      ? lessonTypeByAssignment.get(l.assignmentId)
      : undefined;
    return type === typeFilter;
  });

  async function add() {
    const m = Number(minutes);
    if (!m || m <= 0) return;
    setBusy(true);
    try {
      await api.assignments.recordPractice({
        date,
        minutes: m,
        note: note.trim(),
        assignmentId: assignmentId || null,
      });
      playChime();
      setNote('');
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2 className="mb-2 text-sm font-medium uppercase tracking-wider text-ink-400">
        {isTeacher ? '学生练习记录' : '练习记录'}
      </h2>

      {isTeacher && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-ink-500">课堂类型：</span>
          {[
            { value: '' as const, label: '全部' },
            { value: 'flute' as const, label: '长笛课' },
            { value: 'theory' as const, label: '乐理课' },
          ].map((t) => (
            <button
              key={t.value}
              onClick={() => setTypeFilter(t.value)}
              className={`rounded-full px-2.5 py-1 transition ${
                typeFilter === t.value
                  ? 'bg-brass-500 text-ink-950'
                  : 'bg-ink-800 text-ink-400 hover:bg-ink-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* 学生：记录练习 */}
      {!isTeacher && (
        <div className="card mb-3 space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label">日期</label>
              <input
                type="date"
                className="input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div>
              <label className="label">练习时长（分钟）</label>
              <input
                type="number"
                min={0}
                className="input"
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </div>
            <div>
              <label className="label">关联作业（可选）</label>
              <select
                className="input"
                value={assignmentId}
                onChange={(e) => setAssignmentId(e.target.value)}
              >
                {assignments.length === 0 && (
                  <option value="">暂无作业</option>
                )}
                {groupAssignments(assignments, lessons).map((group) => (
                  <optgroup key={group.key} label={group.label}>
                    {group.items.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label">练习内容 / 备注</label>
            <input
              className="input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="练了什么，遇到什么问题"
            />
          </div>
          <div className="flex justify-end">
            <button onClick={add} disabled={busy} className="btn-primary">
              {busy ? '记录中…' : '记录练习'}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="card px-4 py-10 text-center text-sm text-ink-600">
          载入中…
        </div>
      ) : shown.length === 0 ? (
        <div className="card px-4 py-10 text-center text-sm text-ink-600">
          本周还没有练习记录。
        </div>
      ) : (
        <div className="card divide-y divide-ink-800">
          {groupLogsByType(shown, lessonTypeByAssignment).map((group) => (
            <div key={group.key}>
              <div className="flex items-center gap-2 bg-ink-900/60 px-4 py-1.5">
                <span
                  className={`text-[11px] font-medium ${
                    group.key === 'theory'
                      ? 'text-violet-400'
                      : group.key === 'flute'
                        ? 'text-brass-300'
                        : 'text-ink-400'
                  }`}
                >
                  {group.label}
                </span>
                <span className="text-[11px] text-ink-600">
                  {group.items.length} 条 · 合计{' '}
                  {group.items.reduce((s, l) => s + l.minutes, 0)} 分钟
                </span>
              </div>
              <div className="divide-y divide-ink-800">
                {group.items.map((log) => (
                  <PracticeRow
                    key={log.id}
                    log={log}
                    assignment={assignments.find((x) => x.id === log.assignmentId)}
                    canEdit={!isTeacher}
                    onChanged={onChanged}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function PracticeRow({
  log,
  assignment,
  canEdit,
  onChanged,
}: {
  log: PracticeLog;
  assignment?: Assignment;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [minutes, setMinutes] = useState(String(log.minutes));
  const [note, setNote] = useState(log.note);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await api.assignments.updatePractice(log.id, {
        minutes: Number(minutes) || 0,
        note,
      });
      setEditing(false);
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm('删除这条练习记录？')) return;
    await api.assignments.removePractice(log.id);
    onChanged();
  }

  if (editing) {
    return (
      <div className="space-y-2 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm tabular-nums text-ink-300">{log.date.slice(5)}</span>
          <input
            type="number"
            min={0}
            className="input max-w-[110px] py-1.5"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
          <span className="text-xs text-ink-500">分钟</span>
        </div>
        <input
          className="input py-1.5"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="练习内容 / 备注"
        />
        <div className="flex justify-end gap-2">
          <button
            onClick={() => setEditing(false)}
            className="btn-subtle px-2.5 py-1 text-xs"
          >
            取消
          </button>
          <button
            onClick={save}
            disabled={busy}
            className="btn-primary px-2.5 py-1 text-xs"
          >
            保存
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="w-20 shrink-0 text-sm tabular-nums text-ink-300">
        {log.date.slice(5)}
      </div>
      <span className="chip w-20 shrink-0 justify-center bg-mint-500/15 tabular-nums text-mint-400">
        {log.minutes} 分钟
      </span>
      {assignment && (
        <span className="chip bg-brass-500/10 text-brass-300">
          {assignment.title}
        </span>
      )}
      {log.note && (
        <span className="min-w-0 flex-1 truncate text-xs text-ink-400">
          {log.note}
        </span>
      )}
      <div className="flex-1" />
      {canEdit && (
        <button
          onClick={() => setEditing(true)}
          className="btn-subtle px-2.5 py-1 text-xs"
        >
          编辑
        </button>
      )}
      <button
        onClick={remove}
        className="btn-subtle px-2.5 py-1 text-xs text-rose-400"
      >
        删除
      </button>
    </div>
  );
}
