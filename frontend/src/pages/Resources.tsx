import { useCallback, useEffect, useRef, useState } from 'react';
import { api, downloadJson } from '../api';
import { useAuth } from '../context/AuthContext';
import { playChime } from '../lib/bell';
import type { Resource } from '../types';

const KINDS = [
  { value: 'all', label: '全部', icon: '◈' },
  { value: 'score', label: '乐谱', icon: '𝄞' },
  { value: 'book', label: '书籍', icon: '📖' },
  { value: 'website', label: '网站', icon: '🌐' },
  { value: 'audio', label: '音频', icon: '🎧' },
  { value: 'video', label: '视频', icon: '🎬' },
];

export default function Resources() {
  const { isTeacher } = useAuth();
  const [items, setItems] = useState<Resource[]>([]);
  const [kind, setKind] = useState('all');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [q, setQ] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      setItems(await api.resources.list());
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
    const data = await api.resources.export();
    downloadJson(`随手记-资料库-${new Date().toISOString().slice(0, 10)}.json`, data);
  }

  async function doImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text());
      const res = await api.resources.import(payload);
      playChime();
      alert(`导入完成：新增 ${res.imported} 条`);
      await load();
    } catch (err: any) {
      alert(err?.message ?? '导入失败');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function remove(id: string) {
    if (!confirm('删除这条资料？')) return;
    await api.resources.remove(id);
    load();
  }

  const shown = items.filter((r) => {
    if (kind !== 'all' && r.kind !== kind) return false;
    if (!q.trim()) return true;
    const text = `${r.title} ${r.composer} ${r.description} ${r.tags}`.toLowerCase();
    return text.includes(q.trim().toLowerCase());
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-ink-100">资料库</h1>
          <p className="mt-1 text-sm text-ink-500">
            乐谱、教材、网站链接。可以导出备份或导入分享。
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
          <button onClick={() => fileRef.current?.click()} className="btn-ghost">
            导入
          </button>
          <button onClick={doExport} className="btn-ghost">
            导出
          </button>
          {isTeacher && (
            <button onClick={() => setShowAdd(true)} className="btn-primary">
              添加资料
            </button>
          )}
        </div>
      </header>

      {/* 筛选 */}
      <div className="flex flex-wrap items-center gap-2">
        {KINDS.map((k) => (
          <button
            key={k.value}
            onClick={() => setKind(k.value)}
            className={kind === k.value ? 'chip bg-brass-500 text-ink-950' : 'tag-off'}
          >
            <span>{k.icon}</span>
            {k.label}
          </button>
        ))}
        <div className="ml-auto">
          <input
            className="input w-56 py-1.5"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索…"
          />
        </div>
      </div>

      {loading ? (
        <div className="card px-4 py-16 text-center text-sm text-ink-600">
          载入中…
        </div>
      ) : shown.length === 0 ? (
        <div className="card px-4 py-16 text-center text-sm text-ink-600">
          没有匹配的资料。
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((r) => (
            <div key={r.id} className="card flex flex-col p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink-800 text-lg">
                  {KINDS.find((k) => k.value === r.kind)?.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-base text-ink-100">{r.title}</h3>
                  {r.composer && (
                    <div className="truncate text-xs text-ink-500">
                      {r.composer}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {Array.from({ length: r.difficulty }).map((_, i) => (
                    <span key={i} className="text-xs text-brass-500">
                      ●
                    </span>
                  ))}
                </div>
              </div>

              {r.description && (
                <p className="mt-3 flex-1 text-sm leading-relaxed text-ink-400">
                  {r.description}
                </p>
              )}

              {/* 五线谱 */}
              {r.notation && (
                <div className="mt-3 rounded-xl border border-ink-700 bg-ink-900/70 px-3 py-2.5">
                  <div className="mb-1 text-[10px] text-ink-600">记谱</div>
                  <div className="font-mono text-xs leading-relaxed text-brass-300">
                    {r.notation}
                  </div>
                </div>
              )}

              {r.tags && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {r.tags.split(/[,，、]/).filter(Boolean).map((t) => (
                    <span key={t} className="chip bg-ink-800 text-ink-400">
                      {t.trim()}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-4 flex items-center gap-2 border-t border-ink-800 pt-3">
                {r.url && (
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-ghost px-3 py-1.5 text-xs"
                  >
                    打开 ↗
                  </a>
                )}
                <div className="flex-1" />
                {isTeacher && (
                  <button
                    onClick={() => remove(r.id)}
                    className="btn-danger px-3 py-1.5 text-xs"
                  >
                    删除
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <AddResource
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
   添加资料
   ============================================================ */

function AddResource({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}) {
  const [kind, setKind] = useState('score');
  const [title, setTitle] = useState('');
  const [composer, setComposer] = useState('');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [notation, setNotation] = useState('');
  const [difficulty, setDifficulty] = useState(3);
  const [tags, setTags] = useState('');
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
      await api.resources.create({
        kind: kind as any,
        title: title.trim(),
        composer,
        description,
        url: url || null,
        notation,
        difficulty,
        tags,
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
        <h2 className="mb-4 text-lg font-semibold text-ink-100">添加资料</h2>

        <div className="space-y-4">
          <div>
            <label className="label">类型</label>
            <div className="flex gap-2">
              {KINDS.filter((k) => k.value !== 'all').map((k) => (
                <button
                  key={k.value}
                  onClick={() => setKind(k.value)}
                  className={`flex-1 rounded-lg py-2 text-xs transition ${
                    kind === k.value
                      ? 'bg-brass-500 text-ink-950'
                      : 'bg-ink-800 text-ink-400 hover:bg-ink-700'
                  }`}
                >
                  {k.icon} {k.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">标题</label>
            <input
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="曲名 / 书名 / 网站名"
              autoFocus
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">作者 / 出版方</label>
              <input
                className="input"
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
              />
            </div>
            <div>
              <label className="label">难度（1-5）</label>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    onClick={() => setDifficulty(n)}
                    className={`h-10 flex-1 rounded-md text-sm transition ${
                      difficulty === n
                        ? 'bg-brass-500 text-ink-950'
                        : 'bg-ink-800 text-ink-500 hover:bg-ink-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="label">说明</label>
            <textarea
              className="input min-h-[80px] resize-y"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="这本书/这首曲子好在哪里，适合什么阶段"
            />
          </div>

          <div>
            <label className="label">链接（选填）</label>
            <input
              className="input"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://"
            />
          </div>

          <div>
            <label className="label">记谱内容（选填）</label>
            <textarea
              className="input min-h-[70px] resize-y font-mono text-xs"
              value={notation}
              onChange={(e) => setNotation(e.target.value)}
              placeholder="简谱或音名，例如：C D E F G A G F E D C"
            />
          </div>

          <div>
            <label className="label">标签（逗号分隔）</label>
            <input
              className="input"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="技巧, 音阶, 入门"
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
