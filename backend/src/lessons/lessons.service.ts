import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import {
  Lesson,
  LessonType,
  Schedule,
  User,
  UserRole,
} from '../entities';
import { GamificationService } from '../gamification/gamification.service';
import { POINT_RULES } from '../gamification/gamification-presets';
import { RealtimeService } from '../realtime/realtime.service';

export interface ScheduleInput {
  weekday: number;
  startTime: string;
  endTime: string;
  type?: LessonType;
  location?: string;
  notes?: string;
  active?: boolean;
}

export interface LessonInput {
  date: string;
  type?: LessonType;
  plannedStart?: string;
  plannedEnd?: string;
  scheduleId?: string | null;
  content?: string;
  homework?: string;
  attendance?: 'attended' | 'missed' | null;
}

@Injectable()
export class LessonsService {
  constructor(
    @InjectRepository(Schedule) private readonly schedules: Repository<Schedule>,
    @InjectRepository(Lesson) private readonly lessons: Repository<Lesson>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly gamification: GamificationService,
    private readonly realtime: RealtimeService,
  ) {}

  /* ============================================================
     课表
     ============================================================ */

  /**
   * 课表。
   * - 学生：看自己的课表
   * - 老师：看全部（课表是他排的）
   */
  async listSchedules(userId: string): Promise<Schedule[]> {
    const user = await this.users.findOne({ where: { id: userId } });
    const where =
      user?.role === UserRole.TEACHER
        ? { active: true }
        : { studentId: userId, active: true };

    return this.schedules.find({
      where,
      order: { weekday: 'ASC', startTime: 'ASC' },
    });
  }

  async createSchedule(userId: string, input: ScheduleInput) {
    const teacher = await this.findTeacher();
    const student = await this.findStudent();
    const schedule = this.schedules.create({
      studentId: student.id,
      teacherId: teacher.id,
      weekday: input.weekday,
      startTime: input.startTime,
      endTime: input.endTime,
      type: input.type ?? LessonType.FLUTE,
      location: input.location ?? '',
      notes: input.notes ?? '',
      active: input.active ?? true,
    });
    return this.schedules.save(schedule);
  }

  async updateSchedule(id: string, userId: string, input: Partial<ScheduleInput>) {
    const schedule = await this.getSchedule(id, userId);

    Object.assign(schedule, {
      weekday: input.weekday ?? schedule.weekday,
      startTime: input.startTime ?? schedule.startTime,
      endTime: input.endTime ?? schedule.endTime,
      type: input.type ?? schedule.type,
      location: input.location ?? schedule.location,
      notes: input.notes ?? schedule.notes,
      active: input.active ?? schedule.active,
    });
    return this.schedules.save(schedule);
  }

  async deleteSchedule(id: string, userId: string) {
    const schedule = await this.getSchedule(id, userId);
    schedule.active = false;
    await this.schedules.save(schedule);
    return { ok: true };
  }

  /** 课表项：老师可操作任意，学生只能操作自己的 */
  private async getSchedule(id: string, userId: string) {
    const schedule = await this.schedules.findOne({ where: { id } });
    if (!schedule) throw new NotFoundException('课表项不存在');

    const user = await this.users.findOne({ where: { id: userId } });
    if (user?.role !== UserRole.TEACHER && schedule.studentId !== userId) {
      throw new NotFoundException('课表项不存在');
    }
    return schedule;
  }

  /* ============================================================
     课程
     ============================================================ */

  async listLessons(userId: string, from?: string, to?: string) {
    const where: any = {};
    // 老师看全部，学生的课两边都能看
    const user = await this.users.findOne({ where: { id: userId } });
    if (user?.role !== UserRole.TEACHER) {
      where.studentId = userId;
    }
    if (from && to) where.date = Between(from, to);
    return this.lessons.find({ where, order: { date: 'DESC', plannedStart: 'ASC' } });
  }

  async getLesson(id: string, userId: string) {
    const lesson = await this.lessons.findOne({ where: { id } });
    if (!lesson) throw new NotFoundException('课程不存在');
    if (lesson.studentId !== userId) {
      // 老师也能看
      const teacher = await this.findTeacher();
      if (lesson.teacherId !== teacher.id) throw new NotFoundException('课程不存在');
    }
    return lesson;
  }

  async createLesson(userId: string, input: LessonInput) {
    const teacher = await this.findTeacher();
    const student = await this.findStudent();
    const lesson = this.lessons.create({
      studentId: student.id,
      teacherId: teacher.id,
      scheduleId: input.scheduleId ?? null,
      date: input.date,
      type: input.type ?? LessonType.FLUTE,
      plannedStart: input.plannedStart ?? '10:00',
      plannedEnd: input.plannedEnd ?? '11:00',
      content: input.content ?? '',
      homework: input.homework ?? '',
      status: 'planned',
    });
    return this.lessons.save(lesson);
  }

  /** 更新课程（可以是老师改，也可以是学生改） */
  async updateLesson(id: string, userId: string, input: Partial<LessonInput> & { status?: string }) {
    const lesson = await this.getLesson(id, userId);
    Object.assign(lesson, {
      date: input.date ?? lesson.date,
      type: input.type ?? lesson.type,
      plannedStart: input.plannedStart ?? lesson.plannedStart,
      plannedEnd: input.plannedEnd ?? lesson.plannedEnd,
      content: input.content ?? lesson.content,
      homework: input.homework ?? lesson.homework,
      status: input.status ?? lesson.status,
    });
    if (input.attendance !== undefined) {
      lesson.attendance = input.attendance;
    }
    return this.lessons.save(lesson);
  }

  /**
   * 标记出勤 —— 用于「已过期但没点开始/结束」的课。
   * attended：已上课（按计划时长记为完成）；missed：未上课（标记取消）。
   */
  async markAttendance(id: string, userId: string, attendance: 'attended' | 'missed') {
    const lesson = await this.getLesson(id, userId);
    lesson.attendance = attendance;

    if (attendance === 'attended') {
      const wasCompleted = lesson.status === 'completed';
      if (!lesson.actualStart) lesson.actualStart = new Date().toISOString();
      lesson.actualEnd = lesson.actualEnd ?? new Date().toISOString();
      const [sh, sm] = lesson.plannedStart.split(':').map(Number);
      const [eh, em] = lesson.plannedEnd.split(':').map(Number);
      lesson.durationMinutes = Math.max(0, eh * 60 + em - (sh * 60 + sm));
      lesson.status = 'completed';

      const saved = await this.lessons.save(lesson);
      if (!wasCompleted) {
        await this.gamification.award(
          lesson.studentId,
          POINT_RULES.lesson_completed,
          `补记完成${lesson.type === 'theory' ? '乐理' : '长笛'}课`,
          'lesson',
        );
      }
      return saved;
    }

    // 未上课
    lesson.status = 'cancelled';
    lesson.durationMinutes = 0;
    return this.lessons.save(lesson);
  }

  /**
   * 开始上课 —— 记录实际开始时间
   */
  async startLesson(id: string, userId: string) {
    const lesson = await this.getLesson(id, userId);
    lesson.actualStart = new Date().toISOString();
    lesson.status = 'in_progress';

    const saved = await this.lessons.save(lesson);

    // 通知另一位：课程已开始
    await this.realtime.notify(lesson.studentId, 'lesson:started', {
      id: saved.id,
      date: saved.date,
      type: saved.type,
      plannedStart: saved.plannedStart,
      plannedEnd: saved.plannedEnd,
    });
    await this.realtime.notify(lesson.teacherId, 'lesson:started', {
      id: saved.id,
      date: saved.date,
      type: saved.type,
      plannedStart: saved.plannedStart,
      plannedEnd: saved.plannedEnd,
    });

    // 准点开始有额外奖励
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const [sh, sm] = lesson.plannedStart.split(':').map(Number);
    const plannedMinutes = sh * 60 + sm;
    if (Math.abs(nowMinutes - plannedMinutes) <= 5) {
      await this.gamification.award(
        lesson.studentId,
        POINT_RULES.on_time_start,
        '准时开始上课',
        'lesson',
      );
    }

    return saved;
  }

  /**
   * 结束上课 —— 记录实际结束时间和时长
   */
  async endLesson(id: string, userId: string) {
    const lesson = await this.getLesson(id, userId);
    const end = new Date();
    const wasCompleted = lesson.status === 'completed';

    if (lesson.actualStart) {
      const minutes = Math.max(
        0,
        Math.round((end.getTime() - new Date(lesson.actualStart).getTime()) / 60000),
      );
      lesson.durationMinutes = minutes;
    }
    lesson.actualEnd = end.toISOString();
    lesson.status = 'completed';

    const saved = await this.lessons.save(lesson);

    // 首次完成这节课才给奖励，避免重复点击刷分
    if (!wasCompleted) {
      await this.gamification.award(
        lesson.studentId,
        POINT_RULES.lesson_completed,
        `完成${lesson.type === 'theory' ? '乐理' : '长笛'}课`,
        'lesson',
      );
    }

    return saved;
  }

  async deleteLesson(id: string, userId: string) {
    const lesson = await this.getLesson(id, userId);
    await this.lessons.remove(lesson);
    return { ok: true };
  }

  /**
   * 今日课程 —— 含倒计时信息
   */
  async today(userId: string) {
    const today = this.todayString();
    const user = await this.users.findOne({ where: { id: userId } });
    const where =
      user?.role === UserRole.TEACHER
        ? { date: today }
        : { studentId: userId, date: today };

    const lessons = await this.lessons.find({
      where,
      order: { plannedStart: 'ASC' },
    });

    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    return lessons.map((lesson) => {
      const [sh, sm] = lesson.plannedStart.split(':').map(Number);
      const [eh, em] = lesson.plannedEnd.split(':').map(Number);
      const startMinutes = sh * 60 + sm;
      const endMinutes = eh * 60 + em;

      return {
        ...lesson,
        plannedStartMinutes: startMinutes,
        plannedEndMinutes: endMinutes,
        minutesUntilStart: startMinutes - nowMinutes,
        minutesUntilEnd: endMinutes - nowMinutes,
        isNow: nowMinutes >= startMinutes && nowMinutes < endMinutes,
      };
    });
  }

  /**
   * 按课表自动生成某一周的课程
   */
  async generateWeek(userId: string, weekStart: string): Promise<Lesson[]> {
    const teacher = await this.findTeacher();
    const student = await this.findStudent();
    const schedules = await this.listSchedules(userId);
    const created: Lesson[] = [];

    for (let i = 0; i < 7; i++) {
      const date = this.addDays(weekStart, i);
      const weekday = new Date(`${date}T00:00:00`).getDay();

      for (const s of schedules.filter((x) => x.weekday === weekday)) {
        const exists = await this.lessons.findOne({
          where: { studentId: student.id, date, scheduleId: s.id },
        });
        if (exists) continue;

        const lesson = this.lessons.create({
          studentId: student.id,
          teacherId: teacher.id,
          scheduleId: s.id,
          date,
          type: s.type,
          plannedStart: s.startTime,
          plannedEnd: s.endTime,
          status: 'planned',
        });
        created.push(await this.lessons.save(lesson));
      }
    }
    return created;
  }

  /* ============================================================
     工具
     ============================================================ */

  async findTeacher(): Promise<User> {
    const teacher = await this.users.findOne({ where: { role: UserRole.TEACHER } });
    if (!teacher) throw new NotFoundException('未找到老师账号');
    return teacher;
  }

  async findStudent(): Promise<User> {
    const student = await this.users.findOne({ where: { role: UserRole.STUDENT } });
    if (!student) throw new NotFoundException('未找到学生账号');
    return student;
  }

  todayString(): string {
    const d = new Date();
    return this.toDateString(d);
  }

  toDateString(d: Date): string {
    const p = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  addDays(dateStr: string, days: number): string {
    const d = new Date(`${dateStr}T00:00:00`);
    d.setDate(d.getDate() + days);
    return this.toDateString(d);
  }

  /** 本周一的日期 */
  weekStartString(): string {
    const d = new Date();
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return this.toDateString(d);
  }
}
