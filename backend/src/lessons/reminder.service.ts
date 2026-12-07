import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Lesson, User, UserRole } from '../entities';
import { RealtimeService } from '../realtime/realtime.service';

/**
 * 定时提醒服务。
 *
 * 每分钟检查一次，对「快要上课」和「该下课了」的课程推送提醒。
 * 响铃本身在前端做（浏览器 Audio API），后端负责推送事件。
 */
@Injectable()
export class ReminderService {
  private readonly logger = new Logger(ReminderService.name);

  /** 已经提醒过的课，避免重复推送 */
  private readonly notified = new Set<string>();

  constructor(
    @InjectRepository(Lesson) private readonly lessons: Repository<Lesson>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly realtime: RealtimeService,
  ) {}

  /** 每分钟跑一次 */
  @Cron(CronExpression.EVERY_MINUTE)
  async checkReminders() {
    try {
      await this.scan();
    } catch (err) {
      this.logger.error(`提醒扫描失败: ${err}`);
    }
  }

  async scan() {
    const now = new Date();
    const today = this.toDateString(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const lessons = await this.lessons.find({ where: { date: today } });

    // 提醒同时推给师生两人：谁打开着 App 谁都能收到
    const teacher = await this.users.findOne({
      where: { role: UserRole.TEACHER },
    });

    for (const lesson of lessons) {
      if (lesson.status === 'cancelled' || lesson.status === 'completed') {
        continue;
      }

      const targets = [lesson.studentId];
      if (teacher && teacher.id !== lesson.studentId) {
        targets.push(teacher.id);
      }

      const [sh, sm] = lesson.plannedStart.split(':').map(Number);
      const [eh, em] = lesson.plannedEnd.split(':').map(Number);
      const startMinutes = sh * 60 + sm;
      const endMinutes = eh * 60 + em;

      // 上课前 10 分钟提醒
      const beforeKey = `${lesson.id}:before`;
      if (
        nowMinutes >= startMinutes - 10 &&
        nowMinutes < startMinutes &&
        !this.notified.has(beforeKey)
      ) {
        this.notified.add(beforeKey);
        for (const t of targets) {
          await this.realtime.notify(t, 'lesson:reminder', {
            kind: 'before',
            lesson,
            minutesLeft: startMinutes - nowMinutes,
            message: `${lesson.plannedStart} 的课还有 ${startMinutes - nowMinutes} 分钟开始`,
          });
        }
      }

      // 到点上课
      const startKey = `${lesson.id}:start`;
      if (
        nowMinutes >= startMinutes &&
        nowMinutes < startMinutes + 3 &&
        !this.notified.has(startKey)
      ) {
        this.notified.add(startKey);
        for (const t of targets) {
          await this.realtime.notify(t, 'lesson:reminder', {
            kind: 'start',
            lesson,
            minutesLeft: 0,
            message: `上课时间到了（${lesson.plannedStart}）`,
          });
        }
      }

      // 下课前 5 分钟提醒
      const endSoonKey = `${lesson.id}:endSoon`;
      if (
        nowMinutes >= endMinutes - 5 &&
        nowMinutes < endMinutes &&
        !this.notified.has(endSoonKey)
      ) {
        this.notified.add(endSoonKey);
        for (const t of targets) {
          await this.realtime.notify(t, 'lesson:reminder', {
            kind: 'endSoon',
            lesson,
            minutesLeft: endMinutes - nowMinutes,
            message: `还有 ${endMinutes - nowMinutes} 分钟下课`,
          });
        }
      }

      // 到点下课 —— 响铃
      const endKey = `${lesson.id}:end`;
      if (
        nowMinutes >= endMinutes &&
        nowMinutes < endMinutes + 3 &&
        !this.notified.has(endKey)
      ) {
        this.notified.add(endKey);
        for (const t of targets) {
          await this.realtime.notify(t, 'lesson:reminder', {
            kind: 'end',
            lesson,
            minutesLeft: 0,
            message: '下课时间到了',
          });
        }
      }
    }

    // 清理昨天的记录
    this.cleanup(today);
  }

  /** 清理过期提醒标记 */
  private cleanup(today: string) {
    if (this.notified.size < 200) return;
    const keep = new Set<string>();
    for (const key of this.notified) {
      if (key.includes(today)) keep.add(key);
    }
    this.notified.clear();
    for (const k of keep) this.notified.add(k);
  }

  toDateString(d: Date): string {
    const p = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
}
