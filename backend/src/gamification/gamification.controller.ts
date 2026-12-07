import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { GamificationService } from './gamification.service';

@Controller('gamification')
@UseGuards(JwtAuthGuard)
export class GamificationController {
  constructor(private readonly gamification: GamificationService) {}

  /** 成就 + 积分 + 连续天数 */
  @Get('achievements')
  achievements(@Req() req: any) {
    return this.gamification.listAchievements(req.user.id);
  }

  /** 积分流水 */
  @Get('logs')
  logs(@Req() req: any) {
    return this.gamification.listLogs(req.user.id);
  }

  /** 每日打卡 */
  @Post('check-in')
  checkIn(@Req() req: any) {
    return this.gamification.checkIn(req.user.id);
  }
}
