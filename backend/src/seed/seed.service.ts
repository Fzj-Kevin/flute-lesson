import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import {
  Achievement,
  Lesson,
  LessonType,
  Plan,
  Resource,
  Schedule,
  User,
  UserRole,
} from '../entities';
import { ACHIEVEMENTS } from '../gamification/gamification-presets';

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Schedule) private readonly schedules: Repository<Schedule>,
    @InjectRepository(Lesson) private readonly lessons: Repository<Lesson>,
    @InjectRepository(Resource) private readonly resources: Repository<Resource>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(Achievement)
    private readonly achievements: Repository<Achievement>,
  ) {}

  async onApplicationBootstrap() {
    await this.seed();
  }

  async seed() {
    /* ---------- 用户 ---------- */
    let student = await this.users.findOne({
      where: { role: UserRole.STUDENT },
    });
    if (!student) {
      student = await this.users.save(
        this.users.create({
          username: 'student',
          displayName: '冯振坚',
          passwordHash: await bcrypt.hash('student123', 10),
          role: UserRole.STUDENT,
          avatarColor: '#f59e0b',
        }),
      );
      this.logger.log('已创建学生账号 student / student123');
    } else if (student.displayName === '我') {
      // 旧数据的默认昵称「我」迁移为真实姓名，不覆盖用户自定义过的名字
      student.displayName = '冯振坚';
      await this.users.save(student);
      this.logger.log('已将学生昵称更新为 冯振坚');
    }

    let teacher = await this.users.findOne({ where: { role: UserRole.TEACHER } });
    if (!teacher) {
      teacher = await this.users.save(
        this.users.create({
          username: 'teacher',
          displayName: '老师',
          passwordHash: await bcrypt.hash('teacher123', 10),
          role: UserRole.TEACHER,
          avatarColor: '#0ea5e9',
        }),
      );
      this.logger.log('已创建老师账号 teacher / teacher123');
    } else if (teacher.displayName === '老师' || teacher.displayName === '白老师') {
      // 旧数据的默认昵称迁移为「白璐晴老师」，不覆盖自定义过的名字
      teacher.displayName = '白璐晴老师';
      await this.users.save(teacher);
      this.logger.log('已将老师昵称更新为 白璐晴老师');
    }

    /* ---------- 课表：周三长笛，周五乐理 ---------- */
    const scheduleCount = await this.schedules.count();
    if (scheduleCount === 0) {
      await this.schedules.save([
        this.schedules.create({
          studentId: student.id,
          teacherId: teacher.id,
          weekday: 3, // 周三
          startTime: '10:00',
          endTime: '11:00',
          type: LessonType.FLUTE,
          location: '琴房',
          notes: '长笛课',
        }),
        this.schedules.create({
          studentId: student.id,
          teacherId: teacher.id,
          weekday: 5, // 周五
          startTime: '10:00',
          endTime: '12:00',
          type: LessonType.THEORY,
          location: '琴房',
          notes: '乐理课',
        }),
      ]);
      this.logger.log('已创建默认课表：周三 10:00-11:00 长笛，周五 10:00-12:00 乐理');
    }

    /* ---------- 课表时间迁移：乐理课改为周五 10:15-12:30 ---------- */
    const theorySchedules = await this.schedules.find({
      where: { weekday: 5, type: LessonType.THEORY, active: true },
    });
    for (const s of theorySchedules) {
      if (s.startTime !== '10:15' || s.endTime !== '12:30') {
        s.startTime = '10:15';
        s.endTime = '12:30';
        await this.schedules.save(s);
        this.logger.log('已将乐理课时间更新为 周五 10:15-12:30');
      }
    }

    /* ---------- 资料库 ---------- */
    const resourceCount = await this.resources.count();
    if (resourceCount === 0) {
      await this.resources.save([
        this.resources.create({
          createdBy: teacher.id,
          kind: 'book',
          title: '长笛基础教程',
          composer: '《长笛基础教程》',
          description: '从呼吸和持笛姿势开始，系统训练基本功。适合作为长笛启蒙阶段的教材。',
          difficulty: 2,
          tags: '教材,基础,长笛',
        }),
        this.resources.create({
          createdBy: teacher.id,
          kind: 'book',
          title: '长笛技巧教程',
          composer: '每日长笛练习',
          description: '以吐音、音阶、琶音为主的专项技巧训练，含节拍器标记。',
          difficulty: 3,
          tags: '技巧,练习曲,音阶',
        }),
        this.resources.create({
          createdBy: teacher.id,
          kind: 'score',
          title: '小星星变奏曲',
          composer: '莫扎特',
          description: '入门经典，练习吐音均匀与手指灵活性。',
          notation: 'C  D  E  F  G  A  G  F  E  D  C',
          difficulty: 2,
          tags: '独奏,启蒙,莫扎特',
        }),
        this.resources.create({
          createdBy: teacher.id,
          kind: 'score',
          title: '欢乐颂',
          composer: '贝多芬',
          description: '简单但有表情变化，适合练习乐句走向。',
          notation: 'E E F G | G F E D | C C D E | E. D D |',
          difficulty: 1,
          tags: '独奏,启蒙,贝多芬',
        }),
        this.resources.create({
          createdBy: teacher.id,
          kind: 'website',
          title: '长笛吧',
          description: '国内活跃的长笛爱好者社区，有乐器评测、演出信息和学习交流。',
          url: 'https://www.flute.cn',
          difficulty: 1,
          tags: '社区,资讯',
        }),
        this.resources.create({
          createdBy: teacher.id,
          kind: 'website',
          title: 'IMSLP 乐谱库',
          description: '公共领域乐谱免费库，收录了大量长笛独奏与重奏曲谱。',
          url: 'https://imslp.org',
          difficulty: 2,
          tags: '乐谱,下载,古典',
        }),
        this.resources.create({
          createdBy: teacher.id,
          kind: 'website',
          title: 'YouTube 长笛教学',
          description: '视频形式的教学，适合看具体的运指和呼吸细节。',
          url: 'https://www.youtube.com/results?search_query=flute+tutorial',
          difficulty: 1,
          tags: '视频,教学',
        }),
      ]);
      this.logger.log('已创建默认资料库');
    }

    /* ---------- 学习计划 ---------- */
    const planCount = await this.plans.count();
    if (planCount === 0) {
      await this.plans.save([
        this.plans.create({
          studentId: student.id,
          teacherId: teacher.id,
          title: '每天 10 分钟长音练习',
          description:
            '保持平稳的气息，从 C4 开始，逐个音阶往上，稳定后再加回呼吸。重点是声音不抖。',
          horizon: 'short',
          category: 'technique',
          dueDate: null,
          status: 'pending',
          targetMinutes: 10,
        }),
        this.plans.create({
          studentId: student.id,
          teacherId: teacher.id,
          title: '掌握 C 大调音阶，两个八度',
          description:
            '用节拍器 60bpm 慢练，要求每个音时值均匀、音准无偏差。熟练后提速到 80bpm。',
          horizon: 'mid',
          category: 'piece',
          dueDate: null,
          status: 'pending',
          targetMinutes: 15,
        }),
        this.plans.create({
          studentId: student.id,
          teacherId: teacher.id,
          title: '完整读通《长笛基础教程》第 1-6 课',
          description:
            '每周两课，跟课进度走。遇到不懂的地方先做标记，下次课问老师。',
          horizon: 'long',
          category: 'book',
          dueDate: null,
          status: 'pending',
          targetMinutes: 30,
        }),
        this.plans.create({
          studentId: student.id,
          teacherId: teacher.id,
          title: '弄懂五线谱与简谱对照',
          description:
            '这是乐理课的核心目标之一。建议把常看的调号和音程整理成一张对照表贴在谱架旁。',
          horizon: 'short',
          category: 'theory',
          dueDate: null,
          status: 'pending',
          targetMinutes: 20,
        }),
      ]);
      this.logger.log('已创建默认学习计划');
    }

    /* ---------- 成就 ---------- */
    for (const preset of ACHIEVEMENTS) {
      const exists = await this.achievements.findOne({
        where: { code: preset.code },
      });
      if (!exists) {
        await this.achievements.save(
          this.achievements.create({ ...preset, unlocked: false }),
        );
      }
    }
  }
}
