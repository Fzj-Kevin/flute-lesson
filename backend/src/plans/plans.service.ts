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

  async list(userId: string) {
    return this.plans.find({
      where: { studentId: userId },
      order: { status: 'ASC', dueDate: 'ASC', createdAt: 'DESC' },
    });
  }

  async get(id: string, userId: string) {
    const plan = await this.plans.findOne({ where: { id, studentId: userId } });
    if (!plan) throw new NotFoundException('计划不存在');
    return plan;
  }

  async create(userId: string, input: PlanInput) {
    const teacher = await this.findTeacher();
    const plan = this.plans.create({
      studentId: userId,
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

    // 首次完成计划给积分
    if (!wasDone && saved.status === 'done') {
      await this.gamification.award(
        userId,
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
}
