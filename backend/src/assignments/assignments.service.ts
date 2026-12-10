import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import { Assignment, PracticeLog, User, UserRole } from '../entities';
import { GamificationService } from '../gamification/gamification.service';
import { RealtimeService } from '../realtime/realtime.service';

export interface AssignmentInput {
  title: string;
  description?: string;
  dueDate?: string | null;
  lessonId?: string | null;
}

export interface PracticeInput {
  date: string;
  minutes: number;
  note?: string;
  assignmentId?: string | null;
}

@Injectable()
export class AssignmentsService {
  constructor(
    @InjectRepository(Assignment)
    private readonly assignments: Repository<Assignment>,
    @InjectRepository(PracticeLog)
    private readonly logs: Repository<PracticeLog>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly gamification: GamificationService,
    private readonly realtime: RealtimeService,
  ) {}

  private async role(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    return user?.role;
  }

  private async findStudent(): Promise<User> {
    const student = await this.users.findOne({ where: { role: UserRole.STUDENT } });
    if (!student) throw new NotFoundException('未找到学生账号');
    return student;
  }

  private async findTeacher(): Promise<User> {
    const teacher = await this.users.findOne({ where: { role: UserRole.TEACHER } });
    if (!teacher) throw new NotFoundException('未找到老师账号');
    return teacher;
  }

  /* ---------- 作业 ---------- */

  async list(userId: string) {
    const isTeacher = (await this.role(userId)) === UserRole.TEACHER;
    return this.assignments.find({
      where: isTeacher ? {} : { studentId: userId },
      order: { createdAt: 'DESC' },
    });
  }

  async create(userId: string, input: AssignmentInput) {
    const teacher = await this.findTeacher();
    const student = await this.findStudent();
    const assignment = this.assignments.create({
      studentId: student.id,
      teacherId: teacher.id,
      lessonId: input.lessonId ?? null,
      title: input.title,
      description: input.description ?? '',
      dueDate: input.dueDate ?? null,
      status: 'pending',
    });
    return this.assignments.save(assignment);
  }

  async updateStatus(userId: string, id: string, status: 'pending' | 'done') {
    const assignment = await this.assignments.findOne({ where: { id } });
    if (!assignment) throw new NotFoundException('作业不存在');
    const wasDone = assignment.status === 'done';
    assignment.status = status;
    const saved = await this.assignments.save(assignment);
    // 通知老师：学生完成了作业
    if (status === 'done' && !wasDone) {
      await this.realtime.notify(assignment.teacherId, 'assignment:done', {
        id: saved.id,
        title: saved.title,
        studentId: saved.studentId,
      });
    }
    return saved;
  }

  /** 学生查看新作业后标记为已查看（老师端据此显示「已查看」） */
  async markSeen(userId: string, id: string) {
    const assignment = await this.assignments.findOne({ where: { id } });
    if (!assignment) throw new NotFoundException('作业不存在');
    if (assignment.studentId !== userId) {
      throw new NotFoundException('作业不存在');
    }
    if (!assignment.seenByStudent) {
      assignment.seenByStudent = true;
      await this.assignments.save(assignment);
    }
    return assignment;
  }

  async remove(userId: string, id: string) {
    if ((await this.role(userId)) !== UserRole.TEACHER) {
      throw new NotFoundException('只有老师可以删除作业');
    }
    const assignment = await this.assignments.findOne({ where: { id } });
    if (!assignment) throw new NotFoundException('作业不存在');
    // 学生已有练习记录时不允许删除
    const logCount = await this.logs.count({
      where: { assignmentId: assignment.id },
    });
    if (logCount > 0) {
      throw new BadRequestException(
        '学生已有练习记录，不能删除该作业',
      );
    }
    await this.assignments.remove(assignment);
    return { ok: true };
  }

  /* ---------- 练功记录 ---------- */

  /**
   * 记录列表。
   * - 学生：只看到自己的
   * - 老师：看学生的全部
   * 可选 from/to 过滤。
   */
  async listLogs(userId: string, from?: string, to?: string) {
    const isTeacher = (await this.role(userId)) === UserRole.TEACHER;
    const student = isTeacher ? await this.findStudent() : null;
    const where: any = { studentId: student ? student.id : userId };
    if (from && to) where.date = Between(from, to);
    return this.logs.find({
      where,
      order: { date: 'DESC', createdAt: 'DESC' },
    });
  }

  /**
   * 学生记录某天的练习。
   * 同一天 + 同一作业视为同一条：存在则累加分钟数并更新备注。
   */
  async recordPractice(userId: string, input: PracticeInput) {
    if ((await this.role(userId)) !== UserRole.STUDENT) {
      throw new NotFoundException('只有学生可以记录练习');
    }

    let log = await this.logs.findOne({
      where: {
        studentId: userId,
        date: input.date,
        assignmentId: input.assignmentId ?? null,
      },
    });

    const minutes = Math.max(0, Math.floor(input.minutes ?? 0));

    if (log) {
      log.minutes += minutes;
      if (input.note !== undefined) log.note = input.note;
    } else {
      log = this.logs.create({
        studentId: userId,
        assignmentId: input.assignmentId ?? null,
        date: input.date,
        minutes,
        note: input.note ?? '',
      });
    }
    const saved = await this.logs.save(log);

    // 练功积累积分（每 10 分钟 1 分，封顶 30 分/次），并进入成就体系
    if (minutes > 0) {
      await this.gamification.award(
        userId,
        Math.min(30, Math.ceil(minutes / 10)),
        `练功 ${minutes} 分钟`,
        'practice',
      );
    }

    return saved;
  }

  async removeLog(userId: string, id: string) {
    const log = await this.logs.findOne({ where: { id } });
    if (!log) throw new NotFoundException('记录不存在');
    if (log.studentId !== userId && (await this.role(userId)) !== UserRole.TEACHER) {
      throw new NotFoundException('记录不存在');
    }
    await this.logs.remove(log);
    return { ok: true };
  }

  /** 学生编辑自己的练习记录 */
  async updateLog(
    userId: string,
    id: string,
    input: { minutes?: number; note?: string; date?: string },
  ) {
    const log = await this.logs.findOne({ where: { id } });
    if (!log) throw new NotFoundException('记录不存在');
    if (log.studentId !== userId) throw new NotFoundException('记录不存在');
    if (input.minutes !== undefined) log.minutes = Math.max(0, Math.floor(input.minutes));
    if (input.note !== undefined) log.note = input.note;
    if (input.date !== undefined) log.date = input.date;
    return this.logs.save(log);
  }
}
