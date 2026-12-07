import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Schedule, Lesson, User } from '../entities';
import { LessonsService } from './lessons.service';
import { LessonsController } from './lessons.controller';
import { ReminderService } from './reminder.service';
import { RealtimeModule } from '../realtime/realtime.module';
import { GamificationModule } from '../gamification/gamification.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([Schedule, Lesson, User]),
    RealtimeModule,
    GamificationModule,
  ],
  controllers: [LessonsController],
  providers: [LessonsService, ReminderService],
  exports: [LessonsService],
})
export class LessonsModule {}
