import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { playAchievement, playChime } from '../lib/bell';
import { relativeTime } from '../lib/datetime';
import type { Achievement, PointLog } from '../types';

export default function Achievements() {
  const { refresh } = useAuth();
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [logs, setLogs] = useState<PointLog[]>([]);
  const [points, setPoints] = useState(0);
  const [streak, setStreak] = useState(0);
  const [loading, setLoading] = useState(true);
  const [checkedToday, setCheckedToday] = useState(false);

  const load = useCallback(async () => {
    try {
      const [g, l] = await Promise.all([
        api.gamification.achievements(),
        api.gamification.logs(),
      ]);
      setAchievements(g.achievements);
      setPoints(g.points);
      setStreak(g.streak);
      setLogs(l);
    } catch {
      // 忽略
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function checkIn() {
    const res = await api.gamification.checkIn();
    if (res.alreadyCheckedIn) {
      setCheckedToday(true);
      return;
    }
    playChime();
    if (res.unlocked?.length) playAchievement();
    setCheckedToday(true);
    await load();
    await refresh();
  }

  const nextGoal = achievements
    .filter((a) => !a.unlocked)
    .sort((a, b) => a.pointsRequired - b.pointsRequired)[0];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink-100">成就与积分</h1>
        <p className="mt-1 text-sm text-ink-500">
          认真练琴会有回报。积分绑定真实行为，不虚。
        </p>
      </header>

      {/* 积分卡 */}
      <section className="card p-6">
        <div className="flex flex-wrap items-center gap-6">
          <div className="text-center">
            <div className="text-4xl font-semibold text-brass-300">{points}</div>
            <div className="mt-1 text-xs text-ink-500">当前积分</div>
          </div>

          <div className="text-center">
            <div className="text-4xl font-semibold text-mint-400">{streak}</div>
            <div className="mt-1 text-xs text-ink-500">连续天数</div>
          </div>

          <div className="text-center">
            <div className="text-4xl font-semibold text-ink-200">
              {achievements.filter((a) => a.unlocked).length}
            </div>
            <div className="mt-1 text-xs text-ink-500">已解锁成就</div>
          </div>

          <div className="flex-1" />

          <button
            onClick={checkIn}
            disabled={checkedToday}
            className={checkedToday ? 'btn-ghost' : 'btn-primary'}
          >
            {checkedToday ? '今日已打卡' : '今日打卡'}
          </button>
        </div>

        {/* 下一个目标进度 */}
        {nextGoal && (
          <div className="mt-6">
            <div className="mb-2 flex items-baseline justify-between text-xs">
              <span className="text-ink-400">
                下一个：{nextGoal.icon} {nextGoal.name}
              </span>
              <span className="tabular-nums text-ink-500">
                {points} / {nextGoal.pointsRequired}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-ink-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brass-600 to-brass-400 transition-all"
                style={{
                  width: `${Math.min(100, (points / Math.max(1, nextGoal.pointsRequired)) * 100)}%`,
                }}
              />
            </div>
            <div className="mt-1.5 text-xs text-ink-600">
              {nextGoal.description}
            </div>
          </div>
        )}
      </section>

      {/* 成就墙 */}
      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wider text-ink-400">
          成就墙
        </h2>
        {loading ? (
          <div className="card px-4 py-16 text-center text-sm text-ink-600">
            载入中…
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {achievements.map((a) => (
              <div
                key={a.id}
                className={`card p-4 transition ${
                  a.unlocked
                    ? 'border-brass-500/30 bg-brass-500/5'
                    : 'opacity-60'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl ${
                      a.unlocked
                        ? 'bg-brass-500/15'
                        : 'bg-ink-800 grayscale'
                    }`}
                  >
                    {a.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm ${a.unlocked ? 'text-ink-100' : 'text-ink-400'}`}
                    >
                      {a.name}
                    </div>
                    <div className="mt-0.5 text-xs text-ink-500">
                      {a.description}
                    </div>
                  </div>
                </div>

                {!a.unlocked && (
                  <div className="mt-3">
                    <div className="h-1.5 overflow-hidden rounded-full bg-ink-800">
                      <div
                        className="h-full rounded-full bg-ink-600"
                        style={{
                          width: `${Math.min(100, (a.progress ?? 0) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="mt-1 text-[10px] text-ink-600">
                      {a.pointsRequired} 分解锁
                    </div>
                  </div>
                )}

                {a.unlocked && a.unlockedAt && (
                  <div className="mt-2 text-[10px] text-brass-500/70">
                    {relativeTime(a.unlockedAt)}解锁
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 积分流水 */}
      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wider text-ink-400">
          积分明细
        </h2>
        {logs.length === 0 ? (
          <div className="card px-4 py-10 text-center text-sm text-ink-600">
            还没有积分记录。
          </div>
        ) : (
          <div className="card divide-y divide-ink-800">
            {logs.map((l) => (
              <div
                key={l.id}
                className="flex items-center gap-3 px-4 py-3 text-sm"
              >
                <span
                  className={`w-12 shrink-0 text-right font-medium tabular-nums ${
                    l.points > 0 ? 'text-mint-400' : 'text-rose-400'
                  }`}
                >
                  {l.points > 0 ? `+${l.points}` : l.points}
                </span>
                <span className="min-w-0 flex-1 truncate text-ink-300">
                  {l.reason}
                </span>
                <span className="shrink-0 text-xs text-ink-600">
                  {relativeTime(l.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
