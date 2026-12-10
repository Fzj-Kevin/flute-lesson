import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import {
  addDays,
  friendlyDate,
  formatClock,
  formatCountdown,
  formatDuration,
  lessonTypeLabel,
  todayString,
  weekStart,
} from '../lib/datetime';
import { playChime } from '../lib/bell';
import type {
  Achievement,
  Assignment,
  Lesson,
  Plan,
  PracticeLog,
  Review,
  TodayLesson,
} from '../types';

export default function Dashboard() {
  const { user, isTeacher } = useAuth();
  const { connected } = useRealtime();

  const [today, setToday] = useState<TodayLesson[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [points, setPoints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [newAssignments, setNewAssignments] = useState<Assignment[]>([]);
  const [allAssignments, setAllAssignments] = useState<Assignment[]>([]);
  const [weekLogs, setWeekLogs] = useState<PracticeLog[]>([]);
  const [weekLessons, setWeekLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const ws = weekStart();
      const [t, r, p, g, a, pl, ls] = await Promise.all([
        api.lessons.today(),
        api.reviews.list(),
        api.plans.list(),
        api.gamification.achievements(),
        api.assignments.list(),
        api.assignments.practiceList(ws, addDays(ws, 6)),
        api.lessons.list(ws, addDays(ws, 6)),
      ]);
      setToday(t);
      setReviews(r);
      setPlans(p);
      setAchievements(g.achievements);
      setPoints(g.points);
      setStreak(g.streak);
      setAllAssignments(a);
      setNewAssignments(a.filter((x) => !x.seenByStudent));
      setWeekLogs(pl);
      setWeekLessons(ls);
    } catch {
      // 静默失败
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [load]);

  // 作业相关操作后广播，仪表盘据此刷新提示
  useEffect(() => {
    const onChanged = () => load();
    window.addEventListener('assignments:seen', onChanged);
    window.addEventListener('assignments:changed', onChanged);
    return () => {
      window.removeEventListener('assignments:seen', onChanged);
      window.removeEventListener('assignments:changed', onChanged);
    };
  }, [load]);

  const pendingPlans = plans.filter(
    (p) => p.status === 'pending' || p.status === 'in_progress',
  );
  const unreadReviews = reviews.filter((r) => !r.acknowledged).length;
  const updatedReviews = reviews.filter(
    (r) => r.updatedAt && r.updatedAt !== r.createdAt && !r.acknowledged,
  ).length;

  // 本周按课程统计练习天数（按练习记录的日期，去重计天），老师仪表盘展示
  const ws = weekStart();
  // 每条记录归属哪类课：关联作业 -> 作业关联的课堂类型；无关联算长笛
  const lessonMap = new Map(weekLessons.map((l) => [l.id, l]));
  const assignmentLessonType = new Map<string, string>();
  for (const a of allAssignments) {
    const lesson = a.lessonId ? lessonMap.get(a.lessonId) : null;
    if (lesson) assignmentLessonType.set(a.id, lesson.type);
  }
  const logsByType = (type: 'flute' | 'theory') =>
    weekLogs.filter((l) => {
      const t = l.assignmentId
        ? assignmentLessonType.get(l.assignmentId)
        : undefined;
      return (t ?? 'flute') === type;
    });
  // 每类课程：本周练习过的天数（同一日期只算一天）/ 应练 6 天（7 天留 1 天休息）
  const REQUIRED_DAYS = 6;
  const courseStats = (['flute', 'theory'] as const).map((key) => {
    const days = new Set(
      logsByType(key)
        .filter((l) => l.minutes > 0)
        .map((l) => l.date),
    );
    return {
      key,
      label: key === 'theory' ? '乐理' : '长笛',
      done: days.size,
      required: REQUIRED_DAYS,
    };
  });
  const weekUnseen = allAssignments.filter((a) => !a.seenByStudent).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink-100">
            {greeting()}，{user?.displayName}
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            {friendlyDate(todayString())} ·{' '}
            {connected ? (
              <span className="text-mint-400">提醒已连接</span>
            ) : (
              <span className="text-ink-600">闹钟提醒未连接</span>
            )}
          </p>
        </div>

        <div className="flex gap-2">
          <StatPill label="积分" value={points} accent="brass" />
          {!isTeacher && (
            <StatPill label="连续" value={`${streak} 天`} accent="mint" />
          )}
        </div>
      </header>

      {!isTeacher && newAssignments.length > 0 && (
        <div className="card border-rose-500/40 bg-rose-500/10 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-lg">☑</span>
            <div className="min-w-0 flex-1 text-sm font-medium text-rose-300">
              白璐晴老师布置了新作业（{newAssignments.length}）
            </div>
            <Link
              to={`/assignments?assignmentIds=${newAssignments.map((x) => x.id).join(',')}`}
              className="btn-primary px-3 py-1.5 text-xs"
            >
              去看看
            </Link>
          </div>
          <ul className="mt-2 space-y-1 pl-7">
            {newAssignments.map((a) => (
              <li key={a.id} className="truncate text-xs text-ink-300">
                · {a.title}
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading ? (
        <div className="py-20 text-center text-ink-500">载入中…</div>
      ) : (
        <>
          <section>
            <SectionTitle
              title="今日课程"
              right={
                <Link
                  to="/lessons"
                  className="text-xs text-ink-500 hover:text-ink-300"
                >
                  全部课表 →
                </Link>
              }
            />
            {today.length === 0 ? (
              <EmptyCard text="今天没有课。可以休息一下，或者练练计划里的内容。" />
            ) : (
              <div className="grid gap-3">
                {today.map((lesson) => (
                  <LessonCard key={lesson.id} lesson={lesson} onChanged={load} />
                ))}
              </div>
            )}
          </section>

          <div className="grid gap-3 sm:grid-cols-3">
            {!isTeacher && (
              <QuickCard
                to="/reviews"
                icon="✎"
                title="评语"
                value={
                  updatedReviews > 0
                    ? `${updatedReviews} 条有更新，请重新查看`
                    : `${unreadReviews} 条未读`
                }
                accent="brass"
              />
            )}
            {!isTeacher && (
              <QuickCard
                to="/assignments"
                icon="☑"
                title="作业"
                value="布置 · 练习记录"
                accent="rose"
              />
            )}
            {!isTeacher && (
              <QuickCard
                to="/plans"
                icon="✓"
                title="练习计划"
                value={`${pendingPlans.length} 项进行中`}
                accent="mint"
              />
            )}
          </div>

          {isTeacher && (
            <section>
              <SectionTitle
                title="本周学生作业完成情况"
                right={
                  <Link
                    to="/assignments"
                    className="text-xs text-ink-500 hover:text-ink-300"
                  >
                    去布置作业 →
                  </Link>
                }
              />
              {weekLogs.length === 0 ? (
                <EmptyCard text="本周还没有练习记录。" />
              ) : (
                <Link
                  to="/assignments?focus=practice"
                  className="card block space-y-3 px-4 py-3 transition hover:border-ink-600"
                >
                  {courseStats.map((c) => {
                    const pct = Math.min(100, (c.done / c.required) * 100);
                    return (
                      <div key={c.key}>
                        <div className="flex items-center justify-between text-xs text-ink-500">
                          <span className="text-ink-300">{c.label}课</span>
                          <span className="tabular-nums">
                            练习 {c.done}/{c.required} 天
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-800">
                          <div
                            className={`h-full rounded-full transition-all ${
                              c.done >= c.required ? 'bg-mint-500' : 'bg-brass-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between text-[11px] text-ink-500">
                    <span>点击查看练习记录</span>
                    <span>
                      {weekUnseen > 0 ? `${weekUnseen} 条学生未查看` : '全部已查看'}
                    </span>
                  </div>
                </Link>
              )}
            </section>
          )}

          {isTeacher ? (
            <section>
              <SectionTitle title="最近解锁的成就" />
              {achievements.filter((a) => a.unlocked).length === 0 ? (
                <EmptyCard text="还没有解锁的成就，去完成一节课试试。" />
              ) : (
                <div className="card divide-y divide-ink-800">
                  {achievements
                    .filter((a) => a.unlocked)
                    .slice(-4)
                    .reverse()
                    .map((a) => (
                      <div key={a.id} className="flex items-center gap-3 px-4 py-3">
                        <span className="text-xl">{a.icon}</span>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm text-ink-200">{a.name}</div>
                          <div className="mt-0.5 text-xs text-ink-500">
                            {a.description}
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </section>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <section>
                <SectionTitle
                  title="待完成的目标"
                  right={
                    <Link
                      to="/plans"
                      className="text-xs text-ink-500 hover:text-ink-300"
                    >
                      全部 →
                    </Link>
                  }
                />
                {pendingPlans.length === 0 ? (
                  <EmptyCard text="暂时没有待办目标。" />
                ) : (
                  <div className="card divide-y divide-ink-800">
                    {pendingPlans.slice(0, 5).map((p) => (
                      <div key={p.id} className="flex items-start gap-3 px-4 py-3">
                        <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brass-500" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm text-ink-200">
                            {p.title}
                          </div>
                          <div className="mt-0.5 text-xs text-ink-500">
                            {horizonLabel(p.horizon)} · {categoryLabel(p.category)}
                            {p.targetMinutes > 0 && ` · ${p.targetMinutes} 分钟`}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section>
                <SectionTitle title="最近解锁的成就" />
                {achievements.filter((a) => a.unlocked).length === 0 ? (
                  <EmptyCard text="还没有解锁的成就，去完成一节课试试。" />
                ) : (
                  <div className="card divide-y divide-ink-800">
                    {achievements
                      .filter((a) => a.unlocked)
                      .slice(-4)
                      .reverse()
                      .map((a) => (
                        <div key={a.id} className="flex items-center gap-3 px-4 py-3">
                          <span className="text-xl">{a.icon}</span>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm text-ink-200">{a.name}</div>
                            <div className="mt-0.5 text-xs text-ink-500">
                              {a.description}
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ============================================================
   组件
   ============================================================ */

function SectionTitle({
  title,
  right,
}: {
  title: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <h2 className="text-sm font-medium uppercase tracking-wider text-ink-400">
        {title}
      </h2>
      {right}
    </div>
  );
}

function EmptyCard({ text }: { text: string }) {
  return (
    <div className="card px-4 py-10 text-center text-sm text-ink-600">{text}</div>
  );
}

function StatPill({
  label,
  value,
  accent,
}: {
  label: string;
  value: React.ReactNode;
  accent: 'brass' | 'mint';
}) {
  const color = accent === 'brass' ? 'text-brass-300' : 'text-mint-400';
  return (
    <div className="card px-4 py-2.5 text-center">
      <div className="text-[11px] text-ink-500">{label}</div>
      <div className={`text-lg font-semibold ${color}`}>{value}</div>
    </div>
  );
}

function QuickCard({
  to,
  icon,
  title,
  value,
  accent,
}: {
  to: string;
  icon: string;
  title: string;
  value: string;
  accent: 'brass' | 'rose' | 'mint';
}) {
  const map = {
    brass: 'text-brass-300 bg-brass-500/10',
    rose: 'text-rose-400 bg-rose-500/10',
    mint: 'text-mint-400 bg-mint-500/10',
  };
  return (
    <Link
      to={to}
      className="card flex items-center gap-3 px-4 py-4 transition hover:border-ink-600"
    >
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg ${map[accent]}`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-sm text-ink-200">{title}</div>
        <div className="truncate text-xs text-ink-500">{value}</div>
      </div>
    </Link>
  );
}

/** 课程卡片 —— 含计时器 */
function LessonCard({
  lesson,
  onChanged,
}: {
  lesson: TodayLesson;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const running = lesson.status === 'in_progress';
  const isNow = lesson.isNow;

  useEffect(() => {
    if (!running || !lesson.actualStart) {
      setElapsed(lesson.durationMinutes * 60);
      return;
    }
    const tick = () => {
      const diff =
        (Date.now() - new Date(lesson.actualStart!).getTime()) / 1000;
      setElapsed(Math.max(0, diff));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [running, lesson.actualStart, lesson.durationMinutes]);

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

  const typeLabel = lessonTypeLabel(lesson.type);

  return (
    <div
      className={`card p-4 transition ${
        isNow ? 'animate-pulse-ring border-brass-500/40' : ''
      }`}
    >
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-[140px]">
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold tabular-nums text-ink-100">
              {lesson.plannedStart}
            </span>
            <span className="text-sm text-ink-600">–</span>
            <span className="text-lg tabular-nums text-ink-400">
              {lesson.plannedEnd}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={`chip ${
                lesson.type === 'theory'
                  ? 'bg-violet-500/15 text-violet-400'
                  : 'bg-brass-500/15 text-brass-300'
              }`}
            >
              {typeLabel}
            </span>
            {lesson.status === 'completed' ? (
              <span className="chip bg-mint-500/15 text-mint-400">已完成</span>
            ) : running ? (
              <span className="chip bg-rose-500/15 text-rose-400">上课中</span>
            ) : isNow ? (
              <span className="chip bg-brass-500/20 text-brass-300">该上课了</span>
            ) : (
              <span className="text-xs text-ink-500">
                {formatCountdown(lesson.minutesUntilStart)}
              </span>
            )}
          </div>
        </div>

        <div className="flex-1">
          {running ? (
            <div>
              <div className="text-[11px] text-ink-500">已上课</div>
              <div className="font-mono text-3xl font-semibold tabular-nums text-brass-300">
                {formatClock(elapsed)}
              </div>
            </div>
          ) : lesson.status === 'completed' ? (
            <div>
              <div className="text-[11px] text-ink-500">实际时长</div>
              <div className="text-xl font-semibold text-mint-400">
                {formatDuration(lesson.durationMinutes)}
              </div>
            </div>
          ) : (
            <div>
              <div className="text-[11px] text-ink-500">
                {isNow ? '预计还剩' : '距开始'}
              </div>
              <div className="text-xl font-semibold tabular-nums text-ink-300">
                {isNow
                  ? formatCountdown(lesson.minutesUntilEnd)
                  : formatCountdown(lesson.minutesUntilStart)}
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2">
          {!running && lesson.status !== 'completed' && (
            <button
              onClick={() => act('start')}
              disabled={busy}
              className="btn-primary"
            >
              开始上课
            </button>
          )}
          {running && (
            <button
              onClick={() => act('end')}
              disabled={busy}
              className="btn bg-rose-500/20 text-rose-400 hover:bg-rose-500/30"
            >
              下课
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   工具
   ============================================================ */

function greeting(): string {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export function horizonLabel(h: string): string {
  return h === 'short' ? '短期' : h === 'mid' ? '中期' : '长期';
}

export function categoryLabel(c: string): string {
  const map: Record<string, string> = {
    practice: '练习',
    piece: '曲目',
    theory: '乐理',
    technique: '技术',
    book: '教材',
    other: '其他',
  };
  return map[c] ?? c;
}
