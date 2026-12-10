import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { io, Socket } from 'socket.io-client';
import { useNavigate } from 'react-router-dom';
import { getToken } from '../api';
import { useAuth } from './AuthContext';
import {
  playAchievement,
  playEndBell,
  playPreClassBell,
  playStartBell,
} from '../lib/bell';

export interface Reminder {
  kind: 'before' | 'start' | 'endSoon' | 'end';
  message: string;
  minutesLeft: number;
  lesson: {
    id: string;
    date: string;
    type: string;
    plannedStart: string;
    plannedEnd: string;
  };
}

export interface AppNotification {
  id: string;
  icon: string;
  message: string;
  detail?: string;
  to?: string;
}

interface RealtimeState {
  connected: boolean;
  reminders: Reminder[];
  dismissReminder: (index: number) => void;
  notifications: AppNotification[];
  dismissNotification: (id: string) => void;
  lastPoints: number | null;
}

const RealtimeContext = createContext<RealtimeState | null>(null);

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [lastPoints, setLastPoints] = useState<number | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const pushNotification = useCallback((n: AppNotification) => {
    setNotifications((prev) =>
      prev.some((x) => x.id === n.id) ? prev : [...prev, n],
    );
  }, []);

  useEffect(() => {
    if (!user) return;

    const socket = io('/realtime', {
      query: { userId: user.id },
      transports: ['websocket', 'polling'],
    });

    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    // 课程提醒
    socket.on('lesson:reminder', (data: Reminder) => {
      setReminders((prev) => [...prev, data]);

      // 响铃
      if (data.kind === 'before') playPreClassBell();
      else if (data.kind === 'start') playStartBell();
      else if (data.kind === 'end') playEndBell();

      // 浏览器通知（如果授权了）
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('长笛课提醒', {
          body: data.message,
          icon: '/favicon.ico',
        });
      }
    });

    // 积分变化
    socket.on('points:changed', (data: any) => {
      setLastPoints(data.points);
      if (data.unlocked?.length) {
        playAchievement();
      }
    });

    // 新留言
    socket.on('message:new', (data: any) => {
      playPreClassBell();
      window.dispatchEvent(new Event('messages:new'));
      pushNotification({
        id: `msg-${data?.id ?? Date.now()}`,
        icon: '💬',
        message: '收到新的留言',
        detail: data?.content ?? undefined,
        to: '/messages',
      });
    });

    // 学生完成了作业
    socket.on('assignment:done', (data: any) => {
      pushNotification({
        id: `done-${data?.id ?? Date.now()}`,
        icon: '☑',
        message: '有作业完成了',
        detail: data?.title ?? undefined,
        to: '/assignments',
      });
    });

    // 开始上课
    socket.on('lesson:started', (data: any) => {
      playStartBell();
      pushNotification({
        id: `start-${data?.id ?? Date.now()}`,
        icon: '🎵',
        message: '课程已开始',
        detail: data?.date
          ? `${data.date} ${data.plannedStart}-${data.plannedEnd}`
          : undefined,
        to: '/lessons',
      });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user, pushNotification]);

  // 请求通知权限
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }, []);

  const dismissReminder = useCallback((index: number) => {
    setReminders((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  return (
    <RealtimeContext.Provider
      value={{
        connected,
        reminders,
        dismissReminder,
        notifications,
        dismissNotification,
        lastPoints,
      }}
    >
      {children}
      <ReminderOverlay />
    </RealtimeContext.Provider>
  );
}

/** 全局提醒浮层 */
function ReminderOverlay() {
  const ctx = useContext(RealtimeContext);
  const navigate = useNavigate();
  if (!ctx) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex flex-col items-center gap-2 px-4">
      {ctx.reminders.map((r, i) => (
        <div
          key={`${r.lesson.id}-${r.kind}-${i}`}
          className="pointer-events-auto animate-fade-up flex w-full max-w-md items-center gap-4 rounded-2xl border border-brass-500/30 bg-ink-850/95 px-5 py-4 shadow-2xl backdrop-blur"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brass-500/15 text-lg">
            {r.kind === 'end' ? '🔔' : r.kind === 'start' ? '🎵' : '⏰'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm text-ink-100">{r.message}</div>
            <div className="mt-0.5 text-xs text-ink-500">
              {r.lesson.date} · {r.lesson.plannedStart}-
              {r.lesson.plannedEnd}
            </div>
          </div>
          <button
            onClick={() => ctx.dismissReminder(i)}
            className="btn-subtle shrink-0 px-2 py-1 text-xs"
          >
            知道了
          </button>
        </div>
      ))}

      {ctx.notifications.map((n) => (
        <div
          key={n.id}
          className="pointer-events-auto animate-fade-up flex w-full max-w-md items-center gap-4 rounded-2xl border border-ink-600/50 bg-ink-850/95 px-5 py-4 shadow-2xl backdrop-blur"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink-700/60 text-lg">
            {n.icon}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm text-ink-100">{n.message}</div>
            {n.detail && (
              <div className="mt-0.5 truncate text-xs text-ink-500">
                {n.detail}
              </div>
            )}
          </div>
          {n.to && (
            <button
              onClick={() => {
                navigate(n.to!);
                ctx.dismissNotification(n.id);
              }}
              className="btn-subtle shrink-0 px-2 py-1 text-xs"
            >
              查看
            </button>
          )}
          <button
            onClick={() => ctx.dismissNotification(n.id)}
            className="btn-subtle shrink-0 px-2 py-1 text-xs"
          >
            关闭
          </button>
        </div>
      ))}
    </div>
  );
}

export function useRealtime() {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime 必须在 RealtimeProvider 内使用');
  return ctx;
}
