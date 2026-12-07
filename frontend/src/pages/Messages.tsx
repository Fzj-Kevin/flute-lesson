import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { relativeTime } from '../lib/datetime';
import { playChime } from '../lib/bell';
import type { Message } from '../types';

export default function Messages() {
  const { user, isTeacher } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const [msgs, u] = await Promise.all([
        api.messages.list(),
        api.messages.unreadCount(),
      ]);
      setMessages(msgs);
      // 进入页面自动标记已读
      if (u.count > 0) {
        await api.messages.markRead();
      }
    } catch {
      // 忽略
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function send() {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await api.messages.send(text.trim());
      setText('');
      playChime();
      await load();
    } catch {
      // 忽略
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold text-ink-100">留言</h1>
        <p className="mt-1 text-sm text-ink-500">
          {isTeacher
            ? '学生给你留的消息。会实时提醒。'
            : '给老师的留言。发出去后老师会收到提醒。'}
        </p>
      </header>

      {/* 消息列表 */}
      <div className="card flex max-h-[60vh] min-h-[320px] flex-col">
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <div className="py-16 text-center text-sm text-ink-600">
              还没有留言。说点什么吧。
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.fromUserId === user?.id;
              return (
                <div
                  key={m.id}
                  className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                      mine
                        ? 'bg-brass-500/15 text-ink-100'
                        : 'bg-ink-800 text-ink-200'
                    }`}
                  >
                    {m.pinned && (
                      <div className="mb-1 text-[10px] text-brass-400">📌 置顶</div>
                    )}
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">
                      {m.content}
                    </p>
                    <div className="mt-1 text-[10px] text-ink-500">
                      {mine ? '我' : isTeacher ? '学生' : '老师'} ·{' '}
                      {relativeTime(m.createdAt)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* 输入 */}
        <div className="border-t border-ink-800 p-4">
          <div className="flex gap-2">
            <textarea
              className="input min-h-[52px] flex-1 resize-y"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder="写点什么…（Ctrl + Enter 发送）"
            />
            <button
              onClick={send}
              disabled={busy || !text.trim()}
              className="btn-primary self-end"
            >
              发送
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
