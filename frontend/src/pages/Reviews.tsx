import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, downloadJson } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  addDays,
  friendlyDate,
  lessonTypeLabel,
  monthDay,
  relativeTime,
  weekStartSunday,
} from '../lib/datetime';
import { playChime } from '../lib/bell';
import type { Lesson, Review } from '../types';

export default function Reviews() {
  const { isTeacher } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [weekStartDate, setWeekStartDate] = useState(weekStartSunday());
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'' | 'flute' | 'theory'>('');
  const fileRef = useRef<HTMLInputElement>(null);

  const weekEnd = addDays(weekStartDate, 6);
  const isCurrentWeek = weekStartDate === weekStartSunday();

  // 从课表某节课点进来时，按该课的类型筛选；否则默认全部
  const lessonId = params.get('lessonId');
  useEffect(() => {
    if (!lessonId) {
      setTypeFilter('');
      return;
    }
    api.lessons
      .get(lessonId)
      .then((l) => setTypeFilter(l.type as 'flute' | 'theory'))
      .catch(() => setTypeFilter(''));
  }, [lessonId]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, l] = await Promise.all([
        api.reviews.list(weekStartDate, weekEnd),
        api.lessons.list(weekStartDate, weekEnd),
      ]);
      setReviews(r);
      setLessons(l);
    } catch {
      // 忽略
    } finally {
      setLoading(false);
    }
  }, [weekStartDate, weekEnd]);

  useEffect(() => {
    load();
  }, [load]);

  function shiftWeek(delta: number) {
    setWeekStartDate((d) => addDays(d, delta * 7));
  }

  async function doExport() {
    const data = await api.reviews.export();
    const name = `随手记-评语-${new Date().toISOString().slice(0, 10)}.json`;
    downloadJson(name, data);
  }

  async function doImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const res = await api.reviews.import(payload);
      playChime();
      alert(`导入完成：新增 ${res.imported} 条，更新 ${res.updated} 条`);
      await load();
    } catch (err: any) {
      alert(err?.message ?? '导入失败');
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function acknowledge(id: string) {
    await api.reviews.acknowledge(id);
    playChime();
    load();
  }

  async function remove(id: string) {
    if (!confirm('确定删除这条评语？')) return;
    await api.reviews.remove(id);
    load();
  }

  async function archive(id: string) {
    if (!confirm('归档后不可再修改，确定归档？')) return;
    await api.reviews.archive(id);
    load();
  }

  // 课堂类型筛选：优先用评语关联的课堂类型
  const lessonTypeById = new Map(lessons.map((l) => [l.id, l.type]));
  const shownReviews = typeFilter
    ? reviews.filter((r) => {
        const type = r.lesson?.type ?? (r.lessonId ? lessonTypeById.get(r.lessonId) : undefined);
        return type === typeFilter;
      })
    : reviews;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink-100">评语</h1>
          <p className="mt-1 text-sm text-ink-500">
            {isTeacher
              ? '你写给学生的评语。可以编辑或删除。'
              : '老师给你的评语，看完点「已读」。'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={doImport}
            className="hidden"
          />
          <button
            onClick={doExport}
            className="btn-ghost"
          >
            导出评语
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
            {monthDay(weekStartDate)} – {monthDay(weekEnd)}
          </div>
        </div>
        <button onClick={() => shiftWeek(1)} className="btn-ghost px-3 py-1.5 text-xs">
          下一周 →
        </button>
      </div>

      {/* 课堂类型筛选 */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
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
        {isTeacher && (
          <Link
            to="/reviews/compose"
            className="btn-primary ml-auto px-3 py-1 text-xs"
          >
            + 添加评语
          </Link>
        )}
      </div>

      {/* 评语列表 */}
      {loading ? (
        <div className="card px-4 py-16 text-center text-sm text-ink-600">
          载入中…
        </div>
      ) : shownReviews.length === 0 ? (
        <div className="card px-4 py-16 text-center text-sm text-ink-600">
          本周还没有评语。
          {isTeacher && (
            <Link
              to="/reviews/compose"
              className="ml-1 text-brass-300 hover:underline"
            >
              写第一条 →
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {shownReviews.map((r) => (
            <ReviewCard
              key={r.id}
              review={r}
              isTeacher={isTeacher}
              canAcknowledge={!isTeacher && !r.acknowledged}
              onAcknowledge={() => acknowledge(r.id)}
              onEdit={() => navigate(`/reviews/compose/${r.id}`)}
              onDelete={() => remove(r.id)}
              onArchive={() => archive(r.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   评语卡片
   ============================================================ */

function ReviewCard({
  review,
  isTeacher,
  canAcknowledge,
  onAcknowledge,
  onEdit,
  onDelete,
  onArchive,
}: {
  review: Review;
  isTeacher: boolean;
  canAcknowledge: boolean;
  onAcknowledge: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onArchive: () => void;
}) {
  const [open, setOpen] = useState(false);

  const scoreEntries = Object.entries(review.scores ?? {}).filter(
    ([, v]) => typeof v === 'number',
  );

  const updated = review.updatedAt && review.updatedAt !== review.createdAt;

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        {/* 星级 */}
        <div className="flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <span
              key={n}
              className={`text-base ${
                n <= Math.round(review.rating) ? 'text-brass-400' : 'text-ink-700'
              }`}
            >
              ★
            </span>
          ))}
        </div>

        <div className="text-sm text-ink-300">{friendlyDate(review.date)}</div>

        {review.archived && (
          <span className="chip bg-ink-700/50 text-ink-400">已归档</span>
        )}
        {isTeacher ? (
          review.acknowledged ? (
            <span className="chip bg-mint-500/15 text-mint-400">已读</span>
          ) : updated ? (
            <span className="chip bg-rose-500/15 text-rose-400">学生未读更新</span>
          ) : (
            <span className="chip bg-ink-700/50 text-ink-400">未读</span>
          )
        ) : (
          <>
            {review.acknowledged ? (
              <span className="chip bg-mint-500/15 text-mint-400">已读</span>
            ) : (
              updated && (
                <span className="chip bg-rose-500/15 text-rose-400">
                  有更新：请重新查看
                </span>
              )
            )}
          </>
        )}

        <div className="flex-1" />

        <button
          onClick={() => setOpen((v) => !v)}
          className="btn-subtle px-3 py-1.5 text-xs"
        >
          {open ? '收起' : '展开'}
        </button>

        {canAcknowledge && (
          <button onClick={onAcknowledge} className="btn-primary px-3 py-1.5 text-xs">
            标记已读
          </button>
        )}

        {isTeacher && !review.archived && (
          <>
            <button onClick={onEdit} className="btn-subtle px-3 py-1.5 text-xs">
              编辑
            </button>
            <span className="group relative inline-flex">
              <button onClick={onArchive} className="btn-subtle px-3 py-1.5 text-xs">
                归档
                <span className="ml-0.5 text-[10px] text-ink-500">ⓘ</span>
              </button>
              <span className="pointer-events-none absolute right-0 top-full z-50 mt-2 hidden w-56 rounded-lg border border-ink-700 bg-ink-950 px-3 py-2 text-[11px] leading-relaxed text-ink-300 shadow-xl group-hover:block">
                评语创建满一个月会自动归档。归档后不可再修改，但仍可复制。
              </span>
            </span>
            <button
              onClick={onDelete}
              className="btn-subtle px-3 py-1.5 text-xs text-rose-400"
            >
              删除
            </button>
          </>
        )}

        {isTeacher && review.archived && (
          <button
            onClick={() =>
              navigator.clipboard?.writeText(
                [review.comment, review.teacherNote ? `补充：${review.teacherNote}` : '']
                  .filter(Boolean)
                  .join('\n'),
              )
            }
            className="btn-subtle px-3 py-1.5 text-xs"
          >
            复制
          </button>
        )}
      </div>

      {/* 关联课程信息 */}
      {review.lesson && (
        <div className="flex flex-wrap items-center gap-2 border-t border-ink-800 bg-ink-900/40 px-5 py-2 text-[11px] text-ink-500">
          <span>关联课程：</span>
          <span className="tabular-nums">{review.lesson.date}</span>
          <span className="tabular-nums">
            {review.lesson.plannedStart}–{review.lesson.plannedEnd}
          </span>
          <span className="chip bg-brass-500/10 text-brass-300">
            {lessonTypeLabel(review.lesson.type)}
          </span>
        </div>
      )}

      {/* 评语正文 */}
      <div className="border-t border-ink-800 px-5 py-4">
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-200">
          {review.comment}
        </p>

        {review.teacherNote && (
          <div className="mt-3 rounded-xl border-l-2 border-brass-500/40 bg-ink-900/60 px-3 py-2">
            <div className="text-[11px] text-ink-500">老师的补充</div>
            <p className="mt-0.5 text-sm text-ink-300">{review.teacherNote}</p>
          </div>
        )}

        <div className="mt-3 text-[11px] text-ink-600">
          老师提交于 {relativeTime(review.createdAt)}
          {updated && (
            <>
              {' · '}
              <span className="text-ink-500">
                最近更新 {relativeTime(review.updatedAt!)}
                {review.updateNote ? `（${review.updateNote}）` : ''}
              </span>
            </>
          )}
        </div>
      </div>

      {open && (
        <div className="border-t border-ink-800 bg-ink-900/40 px-5 py-4">
          {scoreEntries.length > 0 && (
            <div className="mb-4">
              <div className="mb-2 text-xs font-medium text-ink-400">
                各项评分
              </div>
              <div className="grid gap-2 sm:grid-cols-4">
                {scoreEntries.map(([key, value]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-lg bg-ink-850 px-3 py-2"
                  >
                    <span className="text-xs text-ink-400">
                      {dimensionLabel(key)}
                    </span>
                    <span className="text-sm font-medium tabular-nums text-brass-300">
                      {value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {review.tags?.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-medium text-ink-400">
                选中的标签
              </div>
              <div className="flex flex-wrap gap-1.5">
                {review.tags.map((t) => (
                  <span key={t} className="tag-off">
                    {tagLabel(t)}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   标签映射（与后端一致）
   ============================================================ */

const DIMENSION_LABELS: Record<string, string> = {
  tone: '音色',
  intonation: '音准',
  rhythm: '节奏',
  breath: '气息',
  articulation: '吐音',
  technique: '技巧',
  musicality: '音乐性',
  practice: '练琴习惯',
};

const TAG_LABELS: Record<string, string> = {
  good_tone: '音色干净',
  good_intonation: '音准很好',
  good_rhythm: '节奏稳',
  good_breath: '气息足',
  good_progress: '进步明显',
  good_musicality: '有音乐感',
  good_homework: '作业完成得好',
  good_tempo: '速度提上来了',
  fix_tone: '音色要再干净',
  fix_intonation: '音准要练',
  fix_rhythm: '节奏偏赶',
  fix_breath: '气息不够',
  fix_articulation: '吐音要清楚',
  fix_posture: '姿势要调整',
  fix_tempo: '速度别太快',
  fix_reading: '视奏要练',
  fix_practice: '练琴要规律',
  fix_tone_hole: '音孔没盖严',
  suggest_scale: '建议加练音阶',
  suggest_long_tone: '建议长音练习',
  suggest_etude: '建议加练练习曲',
  suggest_slow_practice: '建议慢练',
  suggest_record: '建议录音自查',
  suggest_watch: '建议看演出视频',
};

export function dimensionLabel(key: string): string {
  return DIMENSION_LABELS[key] ?? key;
}

export function tagLabel(value: string): string {
  return TAG_LABELS[value] ?? value;
}
