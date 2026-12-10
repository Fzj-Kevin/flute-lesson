import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import { Lesson, Review, User, UserRole } from '../entities';
import { buildComment, toExportFile } from './review-presets';

export interface ReviewInput {
  lessonId?: string;
  date: string;
  scores?: Record<string, number>;
  tags?: string[];
  comment?: string;
  teacherNote?: string;
  rating?: number;
}

@Injectable()
export class ReviewsService {
  constructor(
    @InjectRepository(Review) private readonly reviews: Repository<Review>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Lesson) private readonly lessons: Repository<Lesson>,
  ) {}

  /** 评语预设（前端点选用） */
  presets() {
    const { SCORE_DIMENSIONS, TAG_OPTIONS } = require('./review-presets');
    return { dimensions: SCORE_DIMENSIONS, tags: TAG_OPTIONS };
  }

  /**
   * 列出评语。
   * - 学生：只看老师写给自己的
   * - 老师：看全部（他需要回顾和导出自己写的评语）
   * 可选 from/to 按日期区间过滤（用于「本周」视图）。
   */
  async list(userId: string, from?: string, to?: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) return [];

    // 满一个月的评语自动归档
    await this.autoArchive();

    const where: any = user.role === UserRole.TEACHER ? {} : { studentId: userId };
    if (from && to) where.date = Between(from, to);

    const reviews = await this.reviews.find({
      where,
      order: { date: 'DESC', createdAt: 'DESC' },
    });

    // 关联课程信息一起返回（评语页要展示对应课程）
    const lessonIds = reviews.map((r) => r.lessonId).filter(Boolean) as string[];
    const lessons = lessonIds.length
      ? await this.lessons.find({ where: { id: In(lessonIds) } })
      : [];
    const lessonMap = new Map(lessons.map((l) => [l.id, l]));

    return reviews.map((r) => ({
      ...r,
      lesson: r.lessonId ? lessonMap.get(r.lessonId) ?? null : null,
    }));
  }

  async get(id: string, userId: string) {
    const review = await this.reviews.findOne({ where: { id } });
    if (!review) throw new NotFoundException('评语不存在');
    if (review.studentId !== userId) {
      const teacher = await this.findTeacher();
      if (review.teacherId !== teacher.id) throw new NotFoundException('评语不存在');
    }
    return review;
  }

  async create(userId: string, input: ReviewInput) {
    const teacher = await this.findTeacher();
    const student = await this.findStudent();

    // 关联课程（如果有）
    let lessonId = input.lessonId ?? null;
    let type = 'flute';
    if (lessonId) {
      const lesson = await this.lessons.findOne({ where: { id: lessonId } });
      if (lesson) {
        type = lesson.type;
      }
    } else {
      // 找当天对应的课程
      const lesson = await this.lessons.findOne({
        where: { studentId: student.id, date: input.date },
        order: { plannedStart: 'ASC' },
      });
      if (lesson) {
        lessonId = lesson.id;
        type = lesson.type;
      }
    }

    // 没写正文就自动生成
    const comment =
      input.comment?.trim() ||
      buildComment(input.scores ?? {}, input.tags ?? [], type);

    // 自动算评级
    const rating =
      input.rating ??
      this.deriveRating(input.scores ?? {}, input.tags ?? []);

    const review = this.reviews.create({
      lessonId,
      studentId: student.id,
      teacherId: teacher.id,
      date: input.date,
      scores: input.scores ?? {},
      tags: input.tags ?? [],
      comment,
      teacherNote: input.teacherNote ?? '',
      rating,
      acknowledged: false,
    });
    return this.reviews.save(review);
  }

  async update(id: string, userId: string, input: Partial<ReviewInput>) {
    const review = await this.requireEditable(id, userId);

    const changed: string[] = [];
    if (input.scores !== undefined && JSON.stringify(input.scores) !== JSON.stringify(review.scores)) {
      review.scores = input.scores;
      changed.push('评分');
    }
    if (input.tags !== undefined && JSON.stringify(input.tags) !== JSON.stringify(review.tags)) {
      review.tags = input.tags;
      changed.push('标签');
    }
    if (input.comment !== undefined && input.comment !== review.comment) {
      review.comment = input.comment;
      changed.push('评语正文');
    }
    if (input.teacherNote !== undefined && input.teacherNote !== review.teacherNote) {
      review.teacherNote = input.teacherNote;
      changed.push('补充说明');
    }
    if (input.rating !== undefined) review.rating = input.rating;

    // 标签/分数变了但正文没手动改，重新生成
    if (
      input.comment === undefined &&
      (input.scores !== undefined || input.tags !== undefined)
    ) {
      const lesson = review.lessonId
        ? await this.lessons.findOne({ where: { id: review.lessonId } })
        : null;
      review.comment = buildComment(
        review.scores,
        review.tags,
        lesson?.type ?? 'flute',
      );
      review.rating = this.deriveRating(review.scores, review.tags);
    }

    if (changed.length) {
      review.updateNote = changed.join('、');
      // 有更新则重新变为未读，让学生端收到提醒
      review.acknowledged = false;
      review.acknowledgedAt = null;
    }

    return this.reviews.save(review);
  }

  /** 老师手动归档：归档后不可修改 */
  async archive(id: string, userId: string) {
    const review = await this.requireTeacher(id, userId);
    review.archived = true;
    return this.reviews.save(review);
  }

  /** 满一个月的评语自动归档 */
  async autoArchive() {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - 1);
    const old = await this.reviews.find({
      where: { archived: false },
    });
    const toArchive = old.filter(
      (r) => new Date(r.createdAt).getTime() < cutoff.getTime(),
    );
    for (const r of toArchive) {
      r.archived = true;
      await this.reviews.save(r);
    }
    return toArchive.length;
  }

  /** 学生确认已读（只有学生本人能确认） */
  async acknowledge(id: string, userId: string) {
    const review = await this.get(id, userId);
    if (review.studentId !== userId) {
      throw new NotFoundException('评语不存在');
    }
    review.acknowledged = true;
    review.acknowledgedAt = new Date().toISOString();
    return this.reviews.save(review);
  }

  async remove(id: string, userId: string) {
    const review = await this.requireEditable(id, userId);
    await this.reviews.remove(review);
    return { ok: true };
  }

  /** 只有老师能编辑/删除评语 */
  private async requireTeacher(id: string, userId: string) {
    const review = await this.get(id, userId);
    const user = await this.users.findOne({ where: { id: userId } });
    if (user?.role !== UserRole.TEACHER) {
      throw new NotFoundException('只有老师可以修改评语');
    }
    return review;
  }

  /** 老师可编辑，且未归档 */
  private async requireEditable(id: string, userId: string) {
    const review = await this.requireTeacher(id, userId);
    if (review.archived) {
      throw new NotFoundException('评语已归档，不能再修改');
    }
    return review;
  }

  /* ---------- 导入导出 ---------- */

  async export(userId: string) {
    const reviews = await this.list(userId);
    return toExportFile(reviews);
  }

  /**
   * 导入评语文件。
   * 同一天 + 同一课视为同一条，已存在则覆盖（老师改了评语重新导入）。
   */
  async import(userId: string, payload: any) {
    if (!payload || !Array.isArray(payload.reviews)) {
      throw new NotFoundException('不是有效的评语文件');
    }
    const teacher = await this.findTeacher();
    const student = await this.findStudent();
    let imported = 0;
    let updated = 0;

    for (const item of payload.reviews) {
      if (!item?.date) continue;

      const existing = await this.reviews.findOne({
        where: { studentId: student.id, date: item.date },
        order: { createdAt: 'DESC' },
      });

      if (existing) {
        existing.scores = item.scores ?? {};
        existing.tags = item.tags ?? [];
        existing.comment =
          item.comment?.trim() ||
          buildComment(item.scores ?? {}, item.tags ?? [], item.type);
        existing.teacherNote = item.teacherNote ?? '';
        existing.rating = item.rating ?? this.deriveRating(item.scores ?? {}, item.tags ?? []);
        await this.reviews.save(existing);
        updated++;
      } else {
        const comment =
          item.comment?.trim() ||
          buildComment(item.scores ?? {}, item.tags ?? [], item.type);

        const lesson = await this.lessons.findOne({
          where: { studentId: student.id, date: item.date },
          order: { plannedStart: 'ASC' },
        });

        const review = this.reviews.create({
          lessonId: lesson?.id ?? null,
          studentId: student.id,
          teacherId: teacher.id,
          date: item.date,
          scores: item.scores ?? {},
          tags: item.tags ?? [],
          comment,
          teacherNote: item.teacherNote ?? '',
          rating: item.rating ?? this.deriveRating(item.scores ?? {}, item.tags ?? []),
          acknowledged: false,
        });
        await this.reviews.save(review);
        imported++;
      }
    }
    return { imported, updated };
  }

  /* ---------- 工具 ---------- */

  /** 根据分数和标签推算星级 */
  deriveRating(scores: Record<string, number>, tags: string[]): number {
    const values = Object.values(scores ?? {}).filter(
      (v) => typeof v === 'number',
    );
    let rating = 3;

    if (values.length) {
      rating = values.reduce((a, b) => a + b, 0) / values.length;
    }

    const good = (tags ?? []).filter((t) => t.startsWith('good_')).length;
    const bad = (tags ?? []).filter((t) => t.startsWith('fix_')).length;

    rating += good * 0.12 - bad * 0.15;

    return Math.max(1, Math.min(5, Math.round(rating * 10) / 10));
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
