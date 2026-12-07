import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Plan, User, UserRole } from '../entities';
import { GamificationService } from '../gamification/gamification.service';

export interface PlanInput {
  title: string;
  description?: string;
  horizon?: 'short' | 'mid' | 'long';
  category?: string;
  resourceId?: string | null;
  dueDate?: string | null;
  status?: string;
  targetMinutes?: number;
}

@Injectable()
export class PlansService {
  constructor(
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly gamification: GamificationService,
  ) {}

  /**
   * 列出计划。
   * - 学生：只看分配给自己的
   * - 老师：看全部（他是布置计划的人，需要能看到学生完成情况）
   */
  async list(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) return [];

    const where =
      user.role === UserRole.TEACHER ? {} : { studentId: userId };

    return this.plans.find({
      where,
      order: { status: 'ASC', dueDate: 'ASC', createdAt: 'DESC' },
    });
  }

  async get(id: string, userId: string) {
    const plan = await this.plans.findOne({ where: { id } });
    if (!plan) throw new NotFoundException('计划不存在');

    const user = await this.users.findOne({ where: { id: userId } });
    // 老师可以看任意计划；学生只能看自己的
    if (user?.role !== UserRole.TEACHER && plan.studentId !== userId) {
      throw new NotFoundException('计划不存在');
    }
    return plan;
  }

  /**
   * 创建计划。
   * 计划始终归属于学生（这个 App 只有师生两人），
   * 老师调用时自动挂到学生账号下，学生调用时挂到自己名下。
   */
  async create(userId: string, input: PlanInput) {
    const actor = await this.users.findOne({ where: { id: userId } });
    if (!actor) throw new NotFoundException('用户不存在');

    const teacher = await this.findTeacher();
    const student =
      actor.role === UserRole.TEACHER ? await this.findStudent() : actor;

    const plan = this.plans.create({
      studentId: student.id,
      teacherId: teacher.id,
      title: input.title,
      description: input.description ?? '',
      horizon: input.horizon ?? 'short',
      category: (input.category ?? 'practice') as Plan['category'],
      resourceId: input.resourceId ?? null,
      dueDate: input.dueDate ?? null,
      status: (input.status ?? 'pending') as Plan['status'],
      targetMinutes: input.targetMinutes ?? 0,
    });
    return this.plans.save(plan);
  }

  async update(id: string, userId: string, input: Partial<PlanInput>) {
    const plan = await this.get(id, userId);
    const wasDone = plan.status === 'done';

    Object.assign(plan, {
      title: input.title ?? plan.title,
      description: input.description ?? plan.description,
      horizon: input.horizon ?? plan.horizon,
      category: input.category ?? plan.category,
      resourceId: input.resourceId !== undefined ? input.resourceId : plan.resourceId,
      dueDate: input.dueDate !== undefined ? input.dueDate : plan.dueDate,
      status: input.status ?? plan.status,
      targetMinutes: input.targetMinutes ?? plan.targetMinutes,
    });

    const saved = await this.plans.save(plan);

    // 首次完成计划给积分（记在学生名下）
    if (!wasDone && saved.status === 'done') {
      await this.gamification.award(
        saved.studentId,
        20,
        `完成计划：${saved.title}`,
        'plan',
      );
    }
    return saved;
  }

  async remove(id: string, userId: string) {
    const plan = await this.get(id, userId);
    await this.plans.remove(plan);
    return { ok: true };
  }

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
}
