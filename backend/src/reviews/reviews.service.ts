import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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
   */
  async list(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) return [];

    const where = user.role === UserRole.TEACHER ? {} : { studentId: userId };

    return this.reviews.find({
      where,
      order: { date: 'DESC', createdAt: 'DESC' },
    });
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
    const review = await this.get(id, userId);

    if (input.scores !== undefined) review.scores = input.scores;
    if (input.tags !== undefined) review.tags = input.tags;
    if (input.comment !== undefined) review.comment = input.comment;
    if (input.teacherNote !== undefined) review.teacherNote = input.teacherNote;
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

    return this.reviews.save(review);
  }

  /** 学生确认已读（只有学生本人能确认） */
  async acknowledge(id: string, userId: string) {
    const review = await this.get(id, userId);
    if (review.studentId !== userId) {
      throw new NotFoundException('评语不存在');
    }
    review.acknowledged = true;
    return this.reviews.save(review);
  }

  async remove(id: string, userId: string) {
    const review = await this.get(id, userId);
    await this.reviews.remove(review);
    return { ok: true };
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
