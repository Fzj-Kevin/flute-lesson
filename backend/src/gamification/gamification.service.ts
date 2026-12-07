import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Achievement, PointLog, User } from '../entities';
import { ACHIEVEMENTS } from './gamification-presets';
import { RealtimeService } from '../realtime/realtime.service';

@Injectable()
export class GamificationService {
  constructor(
    @InjectRepository(Achievement)
    private readonly achievements: Repository<Achievement>,
    @InjectRepository(PointLog) private readonly logs: Repository<PointLog>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly realtime: RealtimeService,
  ) {}

  /** 确保成就预设都已写入数据库 */
  async ensurePresets() {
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

  /** 加积分并检查成就解锁 */
  async award(
    userId: string,
    points: number,
    reason: string,
    category = 'general',
  ) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) return null;

    user.points = Math.max(0, user.points + points);
    await this.users.save(user);

    await this.logs.save(
      this.logs.create({ userId, points, reason, category }),
    );

    const unlocked = await this.checkAchievements(user);

    // 实时推送积分变化
    await this.realtime.notify(userId, 'points:changed', {
      points: user.points,
      reason,
      unlocked,
    });

    return { points: user.points, unlocked };
  }

  /** 根据积分解锁成就 */
  async checkAchievements(user: User) {
    const unlocked: Achievement[] = [];
    const all = await this.achievements.find();

    for (const a of all) {
      if (a.unlocked) continue;
      if (user.points >= a.pointsRequired) {
        a.unlocked = true;
        a.unlockedAt = new Date().toISOString();
        await this.achievements.save(a);
        unlocked.push(a);
      }
    }
    return unlocked;
  }

  /** 每日打卡 */
  async checkIn(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) return null;

    const today = this.todayString();
    if (user.lastCheckInDate === today) {
      return {
        points: user.points,
        streak: user.streak,
        alreadyCheckedIn: true,
        unlocked: [],
      };
    }

    const yesterday = this.yesterdayString();
    const continues = user.lastCheckInDate === yesterday;
    user.streak = continues ? user.streak + 1 : 1;
    user.lastCheckInDate = today;
    await this.users.save(user);

    const base = 10;
    const bonus = Math.min(user.streak - 1, 5) * 5;
    const result = await this.award(
      userId,
      base + bonus,
      `连续打卡 ${user.streak} 天`,
      'checkin',
    );

    return {
      points: user.points,
      streak: user.streak,
      bonus,
      alreadyCheckedIn: false,
      unlocked: result?.unlocked ?? [],
    };
  }

  /** 成就列表 */
  async listAchievements(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    await this.ensurePresets();
    const all = await this.achievements.find({
      order: { pointsRequired: 'ASC' },
    });
    return {
      points: user?.points ?? 0,
      streak: user?.streak ?? 0,
      achievements: all.map((a) => ({
        ...a,
        progress: Math.min(
          1,
          (user?.points ?? 0) / Math.max(1, a.pointsRequired),
        ),
      })),
    };
  }

  /** 积分流水 */
  async listLogs(userId: string, limit = 50) {
    return this.logs.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  todayString(): string {
    return this.toDateString(new Date());
  }

  yesterdayString(): string {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return this.toDateString(d);
  }

  toDateString(d: Date): string {
    const p = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
}
