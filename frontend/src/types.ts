export type UserRole = 'student' | 'teacher';
export type LessonType = 'flute' | 'theory' | 'other';

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  avatarColor: string | null;
  points: number;
  streak: number;
  createdAt: string;
}

export interface Schedule {
  id: string;
  studentId: string;
  teacherId: string;
  weekday: number;
  startTime: string;
  endTime: string;
  type: LessonType;
  location: string;
  notes: string;
  active: boolean;
}

export interface Lesson {
  id: string;
  studentId: string;
  teacherId: string;
  scheduleId: string | null;
  date: string;
  type: LessonType;
  plannedStart: string;
  plannedEnd: string;
  actualStart: string | null;
  actualEnd: string | null;
  durationMinutes: number;
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  attendance: 'attended' | 'missed' | null;
  content: string;
  homework: string;
}

/** 带倒计时信息的今日课程 */
export interface TodayLesson extends Lesson {
  plannedStartMinutes: number;
  plannedEndMinutes: number;
  minutesUntilStart: number;
  minutesUntilEnd: number;
  isNow: boolean;
}

export interface ScoreDimension {
  key: string;
  label: string;
  hint: string;
}

export interface TagOption {
  value: string;
  label: string;
  sentence: string;
  tone: 'good' | 'needs-work' | 'neutral';
}

export interface Review {
  id: string;
  lessonId: string | null;
  studentId: string;
  teacherId: string;
  date: string;
  scores: Record<string, number>;
  tags: string[];
  comment: string;
  teacherNote: string;
  rating: number;
  acknowledged: boolean;
  acknowledgedAt: string | null;
  archived: boolean;
  updateNote: string;
  createdAt: string;
  updatedAt?: string;
  /** 关联的课程信息 */
  lesson?: Lesson | null;
}

export interface Assignment {
  id: string;
  studentId: string;
  teacherId: string;
  lessonId: string | null;
  title: string;
  description: string;
  dueDate: string | null;
  status: 'pending' | 'done';
  seenByStudent: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PracticeLog {
  id: string;
  studentId: string;
  assignmentId: string | null;
  date: string;
  minutes: number;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  fromUserId: string;
  toUserId: string;
  content: string;
  read: boolean;
  pinned: boolean;
  createdAt: string;
}

export interface Plan {
  id: string;
  studentId: string;
  teacherId: string;
  title: string;
  description: string;
  horizon: 'short' | 'mid' | 'long';
  category: 'practice' | 'piece' | 'theory' | 'technique' | 'book' | 'other';
  resourceId: string | null;
  dueDate: string | null;
  status: 'pending' | 'in_progress' | 'done' | 'dropped';
  targetMinutes: number;
  createdAt: string;
}

export interface Resource {
  id: string;
  createdBy: string;
  kind: 'score' | 'book' | 'website' | 'audio' | 'video';
  title: string;
  composer: string;
  description: string;
  url: string | null;
  notation: string;
  difficulty: number;
  tags: string;
  createdAt: string;
}

export interface Achievement {
  id: string;
  code: string;
  name: string;
  description: string;
  icon: string;
  pointsRequired: number;
  unlocked: boolean;
  unlockedAt: string | null;
  progress?: number;
}

export interface PointLog {
  id: string;
  userId: string;
  points: number;
  reason: string;
  category: string;
  createdAt: string;
}
