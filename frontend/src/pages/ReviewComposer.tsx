import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, streamSuggestion } from '../api';
import { useAuth } from '../context/AuthContext';
import { friendlyDate, todayString } from '../lib/datetime';
import { playChime, playError } from '../lib/bell';
import type {
  Lesson,
  Plan,
  Review,
  ScoreDimension,
  TagOption,
} from '../types';

export default function ReviewComposer() {
  const { isTeacher } = useAuth();
  const navigate = useNavigate();

  const [dimensions, setDimensions] = useState<ScoreDimension[]>([]);
  const [tagOptions, setTagOptions] = useState<TagOption[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [previous, setPrevious] = useState<Review[]>([]);

  const [lessonId, setLessonId] = useState('');
  const [date, setDate] = useState(todayString());
  const [scores, setScores] = useState<Record<string, number>>({});
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [teacherNote, setTeacherNote] = useState('');
  const [instruction, setInstruction] = useState('');

  const [streaming, setStreaming] = useState(false);
  const [aiHint, setAiHint] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const commentRef = useRef<HTMLTextAreaElement>(null);

  /* ---------- 加载 ---------- */
  useEffect(() => {
    (async () => {
      try {
        const [p, l, revs] = await Promise.all([
          api.reviews.presets(),
          api.lessons.list(),
          api.reviews.list(),
        ]);
        setDimensions(p.dimensions);
        setTagOptions(p.tags);
        setLessons(l);
        setPrevious(revs);

        const pl = await api.plans.list();
        setPlans(pl);

        const st = await api.ai.status();
        setAiHint(st.hint);
      } catch {
        // 忽略
      }
    })();
  }, []);

  /* ---------- 选课 ---------- */
  const selectedLesson = lessons.find((l) => l.id === lessonId);

  useEffect(() => {
    if (selectedLesson) setDate(selectedLesson.date);
  }, [selectedLesson]);

  /* ---------- 标签切换 ---------- */
  const toggleTag = useCallback((value: string) => {
    setTags((prev) =>
      prev.includes(value)
        ? prev.filter((t) => t !== value)
        : [...prev, value],
    );
  }, []);

  /* ---------- AI 生成（Tab 键触发） ---------- */
  const generate = useCallback(async () => {
    if (streaming) return;
    setStreaming(true);
    setError('');
    setComment('');

    try {
      const body = {
        scores,
        tags,
        lessonType: selectedLesson?.type ?? 'flute',
        recentPlans: plans.slice(0, 5).map((p) => ({
          title: p.title,
          status: p.status,
          category: p.category,
        })),
        previousComment: previous[0]?.comment,
        instruction,
      };

      const result = await streamSuggestion(body, (chunk) => {
        setComment((prev) => prev + chunk);
      });

      setComment(result.text);
      setAiHint(
        result.source === 'ai'
          ? '已由大模型生成'
          : '未配置 API Key，使用本地模板引擎',
      );
    } catch (e: any) {
      setError(e?.message ?? '生成失败');
      playError();
    } finally {
      setStreaming(false);
    }
  }, [streaming, scores, tags, selectedLesson, plans, previous, instruction]);

  /* ---------- Tab 键监听 ---------- */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Tab 键在评语框里触发 AI 生成
      const isTextarea =
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLInputElement;

      if (e.key === 'Tab' && isTextarea && !e.shiftKey) {
        e.preventDefault();
        generate();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [generate]);

  /* ---------- 保存 ---------- */
  async function save() {
    setBusy(true);
    setError('');
    try {
      await api.reviews.create({
        lessonId: lessonId || undefined,
        date,
        scores,
        tags,
        comment,
        teacherNote,
      });
      playChime();
      navigate('/reviews');
    } catch (e: any) {
      setError(e?.message ?? '保存失败');
      playError();
    } finally {
      setBusy(false);
    }
  }

  if (!isTeacher) {
    return (
      <div className="card px-4 py-16 text-center">
        <div className="text-4xl">🔒</div>
        <p className="mt-3 text-sm text-ink-400">只有老师可以写评语</p>
        <button onClick={() => navigate('/')} className="btn-ghost mt-4">
          返回
        </button>
      </div>
    );
  }

  const good = tagOptions.filter((t) => t.tone === 'good');
  const bad = tagOptions.filter((t) => t.tone === 'needs-work');
  const sug = tagOptions.filter((t) => t.tone === 'neutral');

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink-100">写评语</h1>
        <p className="mt-1 text-sm text-ink-500">
          点选打分和标签即可，不用打字。按 Tab 键让 AI 帮你写正文。
        </p>
      </header>

      {/* 选课 */}
      <section className="card p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">选择课程</label>
            <select
              className="input"
              value={lessonId}
              onChange={(e) => setLessonId(e.target.value)}
            >
              <option value="">不关联课程（手动填日期）</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.date} · {l.type === 'theory' ? '乐理' : '长笛'} ·{' '}
                  {l.plannedStart}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">日期</label>
            <input
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>
        {selectedLesson && (
          <div className="mt-3 text-xs text-ink-500">
            {friendlyDate(selectedLesson.date)} ·{' '}
            {selectedLesson.plannedStart}–{selectedLesson.plannedEnd}
          </div>
        )}
      </section>

      {/* 打分 */}
      <section className="card p-5">
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-ink-400">
          各维度打分
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {dimensions.map((d) => (
            <div key={d.key}>
              <div className="mb-1 flex items-baseline justify-between">
                <span className="text-sm text-ink-200">{d.label}</span>
                <span className="text-xs tabular-nums text-ink-500">
                  {scores[d.key] ?? '—'}
                </span>
              </div>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    onClick={() =>
                      setScores((prev) => {
                        const next = { ...prev };
                        if (next[d.key] === n) {
                          delete next[d.key];
                        } else {
                          next[d.key] = n;
                        }
                        return next;
                      })
                    }
                    className={`h-8 flex-1 rounded-md text-xs font-medium transition ${
                      scores[d.key] === n
                        ? 'bg-brass-500 text-ink-950'
                        : 'bg-ink-800 text-ink-500 hover:bg-ink-700 hover:text-ink-300'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="mt-1 text-[10px] text-ink-600">{d.hint}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 标签 */}
      <section className="card space-y-5 p-5">
        <TagGroup
          title="做得好的地方"
          options={good}
          selected={tags}
          onToggle={toggleTag}
        />
        <TagGroup
          title="需要改进的地方"
          options={bad}
          selected={tags}
          onToggle={toggleTag}
        />
        <TagGroup
          title="下次的练习建议"
          options={sug}
          selected={tags}
          onToggle={toggleTag}
        />
      </section>

      {/* AI 辅助 */}
      <section className="card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium uppercase tracking-wider text-ink-400">
            评语正文
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-ink-600">{aiHint}</span>
            <button
              onClick={generate}
              disabled={streaming}
              className="btn-primary px-3 py-1.5 text-xs"
            >
              {streaming ? '生成中…' : 'AI 生成 (Tab)'}
            </button>
          </div>
        </div>

        <textarea
          ref={commentRef}
          className="input min-h-[160px] resize-y leading-relaxed"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="点上面的标签后，按 Tab 键自动生成；也可以自己写。"
        />

        <div className="mt-3">
          <label className="label">给 AI 的额外要求（可选）</label>
          <input
            className="input"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            placeholder="比如：语气再鼓励一些 / 简短一点 / 重点提音准"
          />
        </div>

        <div className="mt-4">
          <label className="label">手写补充（可选，唯一需要打字的地方）</label>
          <input
            className="input"
            value={teacherNote}
            onChange={(e) => setTeacherNote(e.target.value)}
            placeholder="一句话补充，只给自己看"
          />
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-400">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2 pb-8">
        <button onClick={() => navigate('/reviews')} className="btn-ghost">
          取消
        </button>
        <button onClick={save} disabled={busy} className="btn-primary">
          {busy ? '保存中…' : '保存评语'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================
   标签组
   ============================================================ */

function TagGroup({
  title,
  options,
  selected,
  onToggle,
}: {
  title: string;
  options: TagOption[];
  selected: string[];
  onToggle: (v: string) => void;
}) {
  if (options.length === 0) return null;

  const toneClass =
    options[0].tone === 'good'
      ? 'tag-good'
      : options[0].tone === 'needs-work'
        ? 'tag-bad'
        : 'tag-neutral';

  return (
    <div>
      <h3 className="mb-2.5 text-xs font-medium text-ink-400">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {options.map((t) => {
          const on = selected.includes(t.value);
          return (
            <button
              key={t.value}
              onClick={() => onToggle(t.value)}
              className={on ? toneClass : 'tag-off'}
              title={t.sentence}
            >
              {on && <span>✓</span>}
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
