import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { relativeTime } from '../lib/datetime';
import type { Message } from '../types';

export default function Messages() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const list = await api.messages.list();
      setMessages(list);
      await api.messages.markRead().catch(() => null);
    } catch {
      // 忽略
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 新留言实时到达时刷新
  useEffect(() => {
    const onNew = () => load();
    window.addEventListener('messages:new', onNew);
    return () => window.removeEventListener('messages:new', onNew);
  }, [load]);

  async function send() {
    if (!content.trim()) return;
    setBusy(true);
    try {
      await api.messages.send(content.trim());
      setContent('');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function togglePin(m: Message) {
    await api.messages.pin(m.id, !m.pinned);
    await load();
  }

  async function remove(m: Message) {
    if (!confirm('确定删除这条留言？')) return;
    await api.messages.remove(m.id);
    await load();
  }

  // 置顶在前，其余按时间倒序
  const sorted = [...messages].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
  const unread = sorted.filter((m) => m.toUserId === user?.id && !m.read).length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink-100">留言</h1>
        <p className="mt-1 text-sm text-ink-500">
          和老师 / 学生互相留言。
          {unread > 0 && ` 有 ${unread} 条未读。`}
        </p>
      </header>

      {/* 写留言 */}
      <section className="card space-y-3 p-4">
        <textarea
          className="input min-h-[80px] resize-y"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="写点什么…"
        />
        <div className="flex justify-end">
          <button
            onClick={send}
            disabled={busy || !content.trim()}
            className="btn-primary"
          >
            {busy ? '发送中…' : '发送'}
          </button>
        </div>
      </section>

      {/* 留言列表 */}
      {loading ? (
        <div className="card px-4 py-16 text-center text-sm text-ink-600">
          载入中…
        </div>
      ) : sorted.length === 0 ? (
        <div className="card px-4 py-16 text-center text-sm text-ink-600">
          还没有留言。
        </div>
      ) : (
        <div ref={listRef} className="space-y-2">
          {sorted.map((m) => {
            const mine = m.fromUserId === user?.id;
            return (
              <div
                key={m.id}
                className={`card px-4 py-3 ${
                  m.pinned ? 'border-brass-500/40 bg-brass-500/5' : ''
                }`}
              >
                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`chip px-2 py-0.5 text-[11px] ${
                      mine
                        ? 'bg-mint-500/15 text-mint-400'
                        : 'bg-brass-500/15 text-brass-300'
                    }`}
                  >
                    {mine ? '我发出的' : '收到的'}
                  </span>
                  {m.pinned && (
                    <span className="text-[11px] text-brass-300">📌 置顶</span>
                  )}
                  {!mine && !m.read && (
                    <span className="text-[11px] text-rose-400">未读</span>
                  )}
                  <span className="ml-auto text-ink-600">
                    {relativeTime(m.createdAt)}
                  </span>
                </div>
                <div className="mt-1.5 whitespace-pre-wrap break-words text-sm text-ink-200">
                  {m.content}
                </div>
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    onClick={() => togglePin(m)}
                    className="btn-subtle px-2.5 py-1 text-xs"
                  >
                    {m.pinned ? '取消置顶' : '置顶'}
                  </button>
                  {mine && (
                    <button
                      onClick={() => remove(m)}
                      className="btn-subtle px-2.5 py-1 text-xs text-rose-400"
                    >
                      删除
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
