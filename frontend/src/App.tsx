import { useEffect } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { unlockAudio } from './lib/bell';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Lessons from './pages/Lessons';
import Reviews from './pages/Reviews';
import ReviewComposer from './pages/ReviewComposer';
import Assignments from './pages/Assignments';
import Messages from './pages/Messages';
import Plans from './pages/Plans';
import Resources from './pages/Resources';
import Achievements from './pages/Achievements';

const NAV = [
  { to: '/', label: '仪表盘', icon: '◎' },
  { to: '/lessons', label: '课表', icon: '◷' },
  { to: '/reviews', label: '评语', icon: '✎' },
  { to: '/assignments', label: '作业', icon: '☑' },
  { to: '/messages', label: '留言', icon: '✉' },
  { to: '/plans', label: '计划', icon: '✓' },
  { to: '/resources', label: '资料', icon: '♫' },
  { to: '/achievements', label: '成就', icon: '★' },
];

function Shell() {
  const { user, isTeacher, logout } = useAuth();

  // 首次交互解锁音频（浏览器要求）
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('click', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  return (
    <div className="flex min-h-screen">
      {/* 侧边栏 */}
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-ink-800 bg-ink-900/50 px-4 py-6 lg:flex">
        <div className="mb-8 px-2">
          <div className="text-lg font-semibold tracking-wide text-brass-300">
            长笛课
          </div>
          <div className="mt-0.5 text-xs text-ink-500">练功笔记</div>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                  isActive
                    ? 'bg-brass-500/15 text-brass-300'
                    : 'text-ink-400 hover:bg-ink-800/60 hover:text-ink-200'
                }`
              }
            >
              <span className="w-4 text-center opacity-70">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}

          {/* 老师端：写评语入口 */}
          {isTeacher && (
            <NavLink
              to="/reviews/compose"
              className={({ isActive }) =>
                `mt-2 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                  isActive
                    ? 'bg-brass-500/15 text-brass-300'
                    : 'text-ink-400 hover:bg-ink-800/60 hover:text-ink-200'
                }`
              }
            >
              <span className="w-4 text-center opacity-70">✎</span>
              写评语
            </NavLink>
          )}
        </nav>

        {/* 用户信息 */}
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-ink-800 bg-ink-850/60 px-3 py-3">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-ink-950"
            style={{ background: user?.avatarColor ?? '#d4a94f' }}
          >
            {user?.displayName?.[0] ?? '?'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm text-ink-200">
              {user?.displayName}
            </div>
            <div className="text-[11px] text-ink-500">
              {isTeacher ? '' : '学生 · '}
              {user?.points ?? 0} 分
            </div>
          </div>
          <button
            onClick={logout}
            className="text-ink-600 transition hover:text-rose-400"
            title="退出登录"
          >
            ⏻
          </button>
        </div>
      </aside>

      {/* 主内容 */}
      <main className="min-w-0 flex-1">
        {/* 移动端导航 */}
        <div className="sticky top-0 z-20 border-b border-ink-800 bg-ink-950/90 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold text-brass-300">长笛课</span>
              <span className="text-[11px] text-ink-500">
                {user?.displayName} · {isTeacher ? '老师' : '学生'}
              </span>
            </div>
            <button
              onClick={logout}
              className="flex items-center gap-1 rounded-lg border border-ink-700 px-2.5 py-1.5 text-xs text-ink-400 transition hover:border-rose-500/40 hover:text-rose-400"
              title="退出登录"
            >
              ⏻ 退出
            </button>
          </div>
          <div className="flex gap-1 overflow-x-auto px-3 pb-2">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs transition ${
                    isActive
                      ? 'bg-brass-500/15 text-brass-300'
                      : 'text-ink-400'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        </div>

        <div className="mx-auto max-w-5xl px-4 py-8 lg:px-8">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/lessons" element={<Lessons />} />
            <Route path="/reviews" element={<Reviews />} />
            <Route path="/reviews/compose" element={<ReviewComposer />} />
            <Route path="/reviews/compose/:id" element={<ReviewComposer />} />
            <Route path="/assignments" element={<Assignments />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/plans" element={<Plans />} />
            <Route path="/resources" element={<Resources />} />
            <Route path="/achievements" element={<Achievements />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

function Gate() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-ink-500">载入中…</div>
      </div>
    );
  }

  if (!user) return <Login />;

  return (
    <RealtimeProvider>
      <Shell />
    </RealtimeProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
