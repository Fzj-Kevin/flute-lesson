/**
 * 奖励体系预设。
 *
 * 目标：让「认真练琴」有正反馈，但不发虚的分数，
 * 而是绑定真实的练习行为。
 */

export interface AchievementPreset {
  code: string;
  name: string;
  description: string;
  icon: string;
  pointsRequired: number;
}

export const ACHIEVEMENTS: AchievementPreset[] = [
  {
    code: 'first_lesson',
    name: '第一节课',
    description: '完成第一次长笛课',
    icon: '🎵',
    pointsRequired: 0,
  },
  {
    code: 'ten_lessons',
    name: '十次课',
    description: '累计完成 10 节课',
    icon: '📚',
    pointsRequired: 200,
  },
  {
    code: 'twenty_lessons',
    name: '二十次课',
    description: '累计完成 20 节课',
    icon: '🎓',
    pointsRequired: 500,
  },
  {
    code: 'week_streak',
    name: '连续一周',
    description: '连续 7 天登录',
    icon: '🔥',
    pointsRequired: 100,
  },
  {
    code: 'month_streak',
    name: '连续一月',
    description: '连续 30 天登录',
    icon: '⚡',
    pointsRequired: 400,
  },
  {
    code: 'first_plan',
    name: '第一个目标',
    description: '完成第一个练习计划',
    icon: '✅',
    pointsRequired: 20,
  },
  {
    code: 'ten_plans',
    name: '十个目标',
    description: '完成 10 个练习计划',
    icon: '🏁',
    pointsRequired: 200,
  },
  {
    code: 'theory_master',
    name: '乐理达人',
    description: '完成 5 节乐理课',
    icon: '🧠',
    pointsRequired: 300,
  },
  {
    code: 'flute_master',
    name: '长笛进阶',
    description: '完成 10 节长笛课',
    icon: '🎼',
    pointsRequired: 300,
  },
  {
    code: 'review_reader',
    name: '认真看评语',
    description: '查看 10 条老师评语',
    icon: '👀',
    pointsRequired: 100,
  },
  {
    code: 'practice_hours',
    name: '十小时练习',
    description: '累计练习满 600 分钟',
    icon: '⏱️',
    pointsRequired: 600,
  },
  {
    code: 'practice_daily',
    name: '每日练功',
    description: '坚持记录每天的练习',
    icon: '📝',
    pointsRequired: 300,
  },
];

/** 积分奖励规则 */
export const POINT_RULES = {
  /** 完成一节课 */
  lesson_completed: 30,
  /** 按时上课（准点开始） */
  on_time_start: 10,
  /** 完成一个计划 */
  plan_completed: 20,
  /** 看完一条评语 */
  review_read: 5,
  /** 每日打卡 */
  daily_check_in: 10,
  /** 连续打卡额外奖励 */
  streak_bonus: 5,
};
