import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { playChime } from '../lib/bell';
import type { Plan, Resource } from '../types';

const HORIZONS: Array<{
  value: Plan['horizon'];
  label: string;
  desc: string;
}> = [
  { value: 'short', label: '短期', desc: '这周就能做到' },
  { value: 'mid', label: '中期', desc: '一个月左右' },
  { value: 'long', label: '长期', desc: '几个月甚至更久' },
];

const CATEGORIES: Array<{ value: Plan['category']; label: string }> = [
  { value: 'practice', label: '日常练习' },
  { value: 'technique', label: '技术专项' },
  { value: 'piece', label: '曲目' },
  { value: 'theory', label: '乐理' },
  { value: 'book', label: '教材' },
  { value: 'other', label: '其他' },
];

const STATUSES: Array<{
  value: Plan['status'];
  label: string;
  color: string;
}> = [
  { value: 'pending', label: '待开始', color: 'text-ink-400' },
  { value: 'in_progress', label: '进行中', color: 'text-sky-400' },
  { value: 'done', label: '已完成', color: 'text-mint-400' },
  { value: 'dropped', label: '已放弃', color: 'text-ink-600' },
];

export default function Plans() {
  const { isTeacher } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [filter, setFilter] = useState<string>('all');

  const load = useCallback(async () => {
    try {
      const [p, r] = await Promise.all([
        api.plans.list(),
        api.resources.list(),
      ]);
      setPlans(p);
      setResources(r);
    } catch {
      // 忽略
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function setStatus(id: string, status: Plan['status']) {
    await api.plans.update(id, { status });
    playChime();
    load();
  }

  async function remove(id: string) {
    if (!confirm('删除这个计划？')) return;
    await api.plans.remove(id);
    load();
  }

  const shown = plans.filter((p) => filter === 'all' || p.status === filter);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink-100">练习计划</h1>
          <p className="mt-1 text-sm text-ink-500">
            老师布置的短期 / 中期 / 长期目标。完成一项得 20 积分。
          </p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary">
          添加计划
        </button>
      </header>

      {/* 筛选 */}
      <div className="flex flex-wrap gap-2">
        {[
          { value: 'all', label: '全部' },
          ...STATUSES,
        ].map((s) => (
          <button
            key={s.value}
            onClick={() => setFilter(s.value)}
            className={
              filter === s.value
                ? 'chip bg-brass-500 text-ink-950'
                : 'tag-off'
            }
          >
            {s.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card px-4 py-16 text-center text-sm text-ink-600">
          载入中…
        </div>
      ) : shown.length === 0 ? (
        <div className="card px-4 py-16 text-center text-sm text-ink-600">
          还没有计划。
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((p) => {
            const linked = resources.find((r) => r.id === p.resourceId);
            const statusInfo = STATUSES.find((s) => s.value === p.status)!;
            return (
              <div key={p.id} className="card p-5">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base text-ink-100">{p.title}</h3>
                      <span className="chip bg-ink-800 text-ink-400">
                        {HORIZONS.find((h) => h.value === p.horizon)?.label}
                      </span>
                      <span className="chip bg-violet-500/15 text-violet-400">
                        {CATEGORIES.find((c) => c.value === p.category)?.label ??
                          p.category}
                      </span>
                      <span className={`chip ${statusInfo.color}`}>
                        {statusInfo.label}
                      </span>
                    </div>

                    {p.description && (
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink-400">
                        {p.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-ink-500">
                      {p.targetMinutes > 0 && (
                        <span>⏱ 每天 {p.targetMinutes} 分钟</span>
                      )}
                      {linked && (
                        <span>
                          📎 {linked.kind === 'book' ? '教材' : '资料'}：
                          {linked.title}
                          {linked.url && (
                            <a
                              href={linked.url}
                              target="_blank"
                              rel="noreferrer"
                              className="ml-1 text-sky-400 hover:underline"
                            >
                              链接
                            </a>
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-1">
                    {p.status !== 'done' && (
                      <button
                        onClick={() =>
                          setStatus(
                            p.id,
                            p.status === 'in_progress' ? 'done' : 'in_progress',
                          )
                        }
                        className="btn-subtle px-3 py-1.5 text-xs"
                      >
                        {p.status === 'in_progress' ? '完成' : '开始'}
                      </button>
                    )}
                    {p.status !== 'done' && p.status !== 'dropped' && (
                      <button
                        onClick={() => setStatus(p.id, 'dropped')}
                        className="btn-subtle px-3 py-1.5 text-xs"
                      >
                        放弃
                      </button>
                    )}
                    {isTeacher && (
                      <button
                        onClick={() => remove(p.id)}
                        className="btn-danger px-3 py-1.5 text-xs"
                      >
                        删除
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAdd && (
        <AddPlan
          resources={resources}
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
   添加计划
   ============================================================ */

function AddPlan({
  resources,
  onClose,
  onSaved,
}: {
  resources: Resource[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [horizon, setHorizon] = useState<Plan['horizon']>('short');
  const [category, setCategory] = useState<Plan['category']>('practice');
  const [resourceId, setResourceId] = useState('');
  const [targetMinutes, setTargetMinutes] = useState(15);
  const [dueDate, setDueDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    if (!title.trim()) {
      setError('请填写标题');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.plans.create({
        title: title.trim(),
        description,
        horizon,
        category,
        resourceId: resourceId || null,
        targetMinutes,
        dueDate: dueDate || null,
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
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="card my-8 w-full max-w-lg p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-4 text-lg font-semibold text-ink-100">添加练习计划</h2>

        <div className="space-y-4">
          <div>
            <label className="label">标题</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="比如：每天 10 分钟长音练习"
              autoFocus
            />
          </div>

          <div>
            <label className="label">具体做法</label>
            <textarea
              className="input min-h-[90px] resize-y"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="写清楚怎么练、达到什么标准"
            />
          </div>

          <div>
            <label className="label">时间跨度</label>
            <div className="grid grid-cols-3 gap-2">
              {HORIZONS.map((h) => (
                <button
                  key={h.value}
                  onClick={() => setHorizon(h.value)}
                  className={`rounded-lg py-2 text-xs transition ${
                    horizon === h.value
                      ? 'bg-brass-500 text-ink-950'
                      : 'bg-ink-800 text-ink-400 hover:bg-ink-700'
                  }`}
                >
                  <div>{h.label}</div>
                  <div className="mt-0.5 text-[10px] opacity-70">{h.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">类型</label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  onClick={() => setCategory(c.value)}
                  className={
                    category === c.value ? 'tag-neutral' : 'tag-off'
                  }
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="label">每天练（分钟）</label>
              <input
                type="number"
                className="input"
                value={targetMinutes}
                onChange={(e) => setTargetMinutes(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="label">截止日期</label>
              <input
                type="date"
                className="input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <div>
              <label className="label">关联资料</label>
              <select
                className="input"
                value={resourceId}
                onChange={(e) => setResourceId(e.target.value)}
              >
                <option value="">不关联</option>
                {resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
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
