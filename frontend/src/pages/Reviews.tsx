import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, downloadJson } from '../api';
import { useAuth } from '../context/AuthContext';
import { friendlyDate } from '../lib/datetime';
import { playChime } from '../lib/bell';
import type { Review } from '../types';

export default function Reviews() {
  const { isTeacher } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setReviews(await api.reviews.list());
    } catch {
      // 忽略
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink-100">评语</h1>
          <p className="mt-1 text-sm text-ink-500">
            {isTeacher
              ? '学生看到的评语。可以导出备份或导入以前的评语。'
              : '老师给你的评语，看完点「已读」。'}
          </p>
        </div>
        <div className="flex gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={doImport}
            className="hidden"
          />
          <button
            onClick={() => fileRef.current?.click()}
            disabled={importing}
            className="btn-ghost"
          >
            {importing ? '导入中…' : '导入评语'}
          </button>
          <button onClick={doExport} className="btn-ghost">
            导出评语
          </button>
          {isTeacher && (
            <Link to="/reviews/compose" className="btn-primary">
              写新评语
            </Link>
          )}
        </div>
      </header>

      {loading ? (
        <div className="card px-4 py-16 text-center text-sm text-ink-600">
          载入中…
        </div>
      ) : reviews.length === 0 ? (
        <div className="card px-4 py-16 text-center text-sm text-ink-600">
          还没有评语。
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
          {reviews.map((r) => (
            <ReviewCard
              key={r.id}
              review={r}
              canAcknowledge={!isTeacher && !r.acknowledged}
              onAcknowledge={() => acknowledge(r.id)}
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
  canAcknowledge,
  onAcknowledge,
}: {
  review: Review;
  canAcknowledge: boolean;
  onAcknowledge: () => void;
}) {
  const [open, setOpen] = useState(false);

  const scoreEntries = Object.entries(review.scores ?? {}).filter(
    ([, v]) => typeof v === 'number',
  );

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        {/* 星级 */}
        <div className="flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <span
              key={n}
              className={`text-base ${
                n <= Math.round(review.rating)
                  ? 'text-brass-400'
                  : 'text-ink-700'
              }`}
            >
              ★
            </span>
          ))}
        </div>

        <div className="text-sm text-ink-300">{friendlyDate(review.date)}</div>

        {review.acknowledged && (
          <span className="chip bg-mint-500/15 text-mint-400">已读</span>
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
      </div>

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
