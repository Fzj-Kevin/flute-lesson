import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { playError } from '../lib/bell';

const PRESETS = [
  { username: 'student', password: 'student123', label: '学生端', desc: '我' },
  { username: 'teacher', password: 'teacher123', label: '老师端', desc: '老师' },
];

const QUICK_ROLES = [
  { role: 'student' as const, label: '我是学生', desc: '长笛课 · 乐理课 · 练功' },
  { role: 'teacher' as const, label: '我是老师', desc: '写评语 · 布置作业' },
];

export default function Login() {
  const { login, quickLogin } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [quickEnabled, setQuickEnabled] = useState(false);

  // 后端开启 QUICK_LOGIN 时显示免密入口
  useEffect(() => {
    api.auth
      .config()
      .then((c) => setQuickEnabled(!!c?.quickLogin))
      .catch(() => setQuickEnabled(false));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(username.trim(), password);
    } catch (err: any) {
      setError(err?.message ?? '登录失败');
      playError();
    } finally {
      setBusy(false);
    }
  }

  async function quick(role: 'student' | 'teacher') {
    setError('');
    setBusy(true);
    try {
      await quickLogin(role);
    } catch (err: any) {
      setError(err?.message ?? '快捷登录失败');
      playError();
    } finally {
      setBusy(false);
    }
  }

  function quickFill(u: string, p: string) {
    setUsername(u);
    setPassword(p);
    setError('');
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        {/* 标题 */}
        <div className="mb-8 text-center">
          <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-brass-500/15 text-2xl text-brass-300">
            𝄞
          </div>
          <h1 className="text-xl font-semibold text-ink-100">长笛课</h1>
          <p className="mt-1 text-sm text-ink-500">上课记录 · 评语 · 练功计划</p>
        </div>

        {/* 免密快捷入口（仅后端开启时显示） */}
        {quickEnabled && (
          <div className="mb-4 space-y-2">
            {QUICK_ROLES.map((r) => (
              <button
                key={r.role}
                onClick={() => quick(r.role)}
                disabled={busy}
                className="btn-primary w-full py-3.5"
              >
                <span className="text-base">{r.label}</span>
                <span className="ml-2 text-xs font-normal opacity-75">
                  {r.desc}
                </span>
              </button>
            ))}
            <div className="flex items-center gap-3 py-1">
              <div className="h-px flex-1 bg-ink-800" />
              <span className="text-[11px] text-ink-600">或使用账号密码</span>
              <div className="h-px flex-1 bg-ink-800" />
            </div>
          </div>
        )}

        <form onSubmit={submit} className="card space-y-4 p-6">
          <div>
            <label className="label">用户名</label>
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="student 或 teacher"
              autoComplete="username"
              autoFocus={!quickEnabled}
            />
          </div>

          <div>
            <label className="label">密码</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !username || !password}
            className="btn-primary w-full"
          >
            {busy ? '登录中…' : '登录'}
          </button>
        </form>

        {/* 快捷填充 */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.username}
              onClick={() => quickFill(p.username, p.password)}
              className="card px-3 py-2.5 text-left transition hover:border-brass-500/40"
            >
              <div className="text-xs font-medium text-ink-200">{p.label}</div>
              <div className="mt-0.5 text-[11px] text-ink-500">{p.desc}</div>
            </button>
          ))}
        </div>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-600">
          演示账号：student / student123
          <br />
          teacher / teacher123
        </p>
      </div>
    </div>
  );
}
