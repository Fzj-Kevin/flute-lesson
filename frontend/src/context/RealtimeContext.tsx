import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { io, Socket } from 'socket.io-client';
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

interface RealtimeState {
  connected: boolean;
  reminders: Reminder[];
  dismissReminder: (index: number) => void;
  lastPoints: number | null;
}

const RealtimeContext = createContext<RealtimeState | null>(null);

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [lastPoints, setLastPoints] = useState<number | null>(null);
  const socketRef = useRef<Socket | null>(null);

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
    socket.on('message:new', () => {
      playPreClassBell();
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user]);

  // 请求通知权限
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  }, []);

  const dismissReminder = useCallback((index: number) => {
    setReminders((prev) => prev.filter((_, i) => i !== index));
  }, []);

  return (
    <RealtimeContext.Provider
      value={{ connected, reminders, dismissReminder, lastPoints }}
    >
      {children}
      <ReminderOverlay />
    </RealtimeContext.Provider>
  );
}

/** 全局提醒浮层 */
function ReminderOverlay() {
  const ctx = useContext(RealtimeContext);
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
    </div>
  );
}

export function useRealtime() {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime 必须在 RealtimeProvider 内使用');
  return ctx;
}
