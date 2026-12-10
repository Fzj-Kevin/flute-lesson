/** 日期与时间工具 */

export const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function todayString(): string {
  return toDateString(new Date());
}

export function toDateString(d: Date): string {
  const p = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseDate(s: string): Date {
  return new Date(`${s}T00:00:00`);
}

export function addDays(dateStr: string, days: number): string {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + days);
  return toDateString(d);
}

/** 本周一的日期 */
export function weekStart(dateStr = todayString()): string {
  const d = parseDate(dateStr);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toDateString(d);
}

/** 某日起所在周的周日起点（周日为一周第一天，对应课表的周日→周六） */
export function weekStartSunday(dateStr = todayString()): string {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() - d.getDay());
  return toDateString(d);
}

/** 日期范围内的每一天 */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let cur = from;
  while (cur <= to) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

/** "2026-12-10" -> "12月10日" */
export function monthDay(dateStr: string): string {
  const [, m, d] = dateStr.split('-').map(Number);
  return `${m}月${d}日`;
}

/** "10:00" -> 600 */
export function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** 600 -> "10:00" */
export function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const p = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${p(h)}:${p(m)}`;
}

/** 时长格式化：65 -> "1 小时 5 分钟" */
export function formatDuration(mins: number): string {
  if (!mins || mins < 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h && m) return `${h} 小时 ${m} 分钟`;
  if (h) return `${h} 小时`;
  return `${m} 分钟`;
}

/** 倒计时格式化 */
export function formatCountdown(mins: number): string {
  if (mins === 0) return '就是现在';
  if (mins > 0) {
    if (mins < 60) return `${mins} 分钟后`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h} 小时 ${m} 分钟后` : `${h} 小时后`;
  }
  return `已过 ${Math.abs(mins)} 分钟`;
}

/** "3 小时前" / "刚刚" */
export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return `${mins} 分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return new Date(iso).toLocaleDateString('zh-CN');
}

/** 日期友好显示 */
export function friendlyDate(dateStr: string): string {
  const today = todayString();
  if (dateStr === today) return '今天';
  if (dateStr === addDays(today, 1)) return '明天';
  if (dateStr === addDays(today, -1)) return '昨天';
  const d = parseDate(dateStr);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${WEEKDAY_CN[d.getDay()]}`;
}

/** 课程类型 -> 中文名称 */
export function lessonTypeLabel(type: string): string {
  if (type === 'theory') return '乐理课';
  if (type === 'other') return '课堂';
  return '长笛课';
}

/** 秒 -> mm:ss */
export function formatClock(totalSeconds: number): string {  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  const p = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${p(m)}:${p(sec)}`;
}
