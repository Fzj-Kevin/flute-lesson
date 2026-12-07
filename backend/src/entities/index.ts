import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** 用户角色 */
export enum UserRole {
  STUDENT = 'student',
  TEACHER = 'teacher',
}

/**
 * 用户。仅两名：学生（我）和老师。
 */
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  username: string;

  @Column()
  displayName: string;

  @Column()
  passwordHash: string;

  @Column({ type: 'varchar', default: UserRole.STUDENT })
  role: UserRole;

  @Column({ nullable: true })
  avatarColor: string;

  @Column({ default: 0 })
  points: number;

  @Column({ default: 0 })
  streak: number;

  @Column({ nullable: true })
  lastCheckInDate: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/** 课程类型 */
export enum LessonType {
  FLUTE = 'flute',
  THEORY = 'theory',
  OTHER = 'other',
}

/**
 * 课表 —— 固定的每周安排。
 * 例如：每周三 10:00-11:00 长笛课，周五 10:00-12:00 乐理课。
 */
@Entity('schedules')
@Index(['studentId', 'weekday'])
export class Schedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  studentId: string;

  @Column()
  teacherId: string;

  /** 0=周日, 1=周一, ... 6=周六 */
  @Column({ type: 'int' })
  weekday: number;

  /** 开始时间，HH:mm */
  @Column()
  startTime: string;

  /** 结束时间，HH:mm */
  @Column()
  endTime: string;

  @Column({ type: 'varchar', default: LessonType.FLUTE })
  type: LessonType;

  @Column({ default: '' })
  location: string;

  @Column({ default: '' })
  notes: string;

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/**
 * 一次实际发生的课。
 */
@Entity('lessons')
export class Lesson {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  studentId: string;

  @Column()
  teacherId: string;

  /** 关联的课程 */
  @Column({ nullable: true })
  scheduleId: string | null;

  /** 上课日期，YYYY-MM-DD */
  @Index(['studentId', 'date'])
  @Column()
  date: string;

  @Column({ type: 'varchar', default: LessonType.FLUTE })
  type: LessonType;

  /** 预计上课时间，HH:mm */
  @Column()
  plannedStart: string;

  /** 预计下课时间，HH:mm */
  @Column()
  plannedEnd: string;

  /** 实际开始时间 ISO */
  @Column({ nullable: true })
  actualStart: string | null;

  /** 实际结束时间 ISO */
  @Column({ nullable: true })
  actualEnd: string | null;

  /** 实际时长（分钟） */
  @Column({ default: 0 })
  durationMinutes: number;

  @Column({ default: 'planned' })
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';

  @Column({ default: '' })
  content: string;

  @Column({ default: '' })
  homework: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/**
 * 结构化评语。
 *
 * 不用纯文字，而是「打分 + 标签 + 评语模板 + 可选补充文字」，
 * 老师点选即可完成大部分工作。
 */
@Entity('reviews')
export class Review {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** 关联的课程（可以为空，比如临时加的评语） */
  @Column({ nullable: true })
  lessonId: string | null;

  @Column()
  studentId: string;

  @Column()
  teacherId: string;

  /** 课前日期 YYYY-MM-DD */
  @Column()
  date: string;

  /** 各维度评分 1-5 */
  @Column({ type: 'simple-json', nullable: true })
  scores: Record<string, number>;

  /** 选中的标签（结构化评语的来源） */
  @Column({ type: 'simple-json', nullable: true })
  tags: string[];

  /** 评语正文（可由模板生成 + 老师编辑） */
  @Column({ type: 'text', default: '' })
  comment: string;

  /** 老师手写补充（唯一需要打字的字段） */
  @Column({ type: 'text', default: '' })
  teacherNote: string;

  /** 评级：1-5 星 */
  @Column({ default: 3 })
  rating: number;

  /** 是否已读（学生看过） */
  @Column({ default: false })
  acknowledged: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/**
 * 留言板 —— 学生给老师的留言，老师需要查看。
 */
@Entity('messages')
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  fromUserId: string;

  @Column()
  toUserId: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ default: false })
  read: boolean;

  /** 重要标记 */
  @Column({ default: false })
  pinned: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/**
 * 学习计划 / 目标。
 */
@Entity('plans')
export class Plan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  studentId: string;

  @Column()
  teacherId: string;

  @Column()
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  /** 短期 / 中期 / 长期 */
  @Column({ default: 'short' })
  horizon: 'short' | 'mid' | 'long';

  /** 目标类型 */
  @Column({ default: 'practice' })
  category: 'practice' | 'piece' | 'theory' | 'technique' | 'book' | 'other';

  /** 关联乐谱 */
  @Column({ nullable: true })
  resourceId: string | null;

  /** 截止日期 YYYY-MM-DD */
  @Column({ nullable: true })
  dueDate: string | null;

  @Column({ default: 'pending' })
  status: 'pending' | 'in_progress' | 'done' | 'dropped';

  /** 每次练习分钟数（用于计算积分） */
  @Column({ default: 0 })
  targetMinutes: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/**
 * 资料库：乐谱、书籍、网站链接。
 */
@Entity('resources')
export class Resource {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  createdBy: string;

  /** 乐谱 / 书籍 / 网站 */
  @Column({ default: 'score' })
  kind: 'score' | 'book' | 'website' | 'audio' | 'video';

  @Column()
  title: string;

  @Column({ default: '' })
  composer: string;

  @Column({ default: '' })
  description: string;

  /** 外部链接 */
  @Column({ nullable: true })
  url: string | null;

  /** 五线谱内容 */
  @Column({ type: 'text', default: '' })
  notation: string;

  /** 难度 1-5 */
  @Column({ default: 3 })
  difficulty: number;

  @Column({ default: '' })
  tags: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

/**
 * 成就 / 徽章。
 */
@Entity('achievements')
export class Achievement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  code: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column()
  icon: string;

  /** 解锁需要的积分 */
  @Column({ default: 0 })
  pointsRequired: number;

  @Column({ default: false })
  unlocked: boolean;

  @Column({ nullable: true })
  unlockedAt: string | null;

  @CreateDateColumn()
  createdAt: Date;
}

/**
 * 积分流水。
 */
@Entity('point_logs')
export class PointLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userId: string;

  /** 正数加分，负数扣分 */
  @Column()
  points: number;

  @Column()
  reason: string;

  @Column({ default: '' })
  category: string;

  @CreateDateColumn()
  createdAt: Date;
}

/**
 * 导出全部实体，供 TypeOrmModule.forRoot 使用。
 */
export const entities = [
  User,
  Schedule,
  Lesson,
  Review,
  Message,
  Plan,
  Resource,
  Achievement,
  PointLog,
];
