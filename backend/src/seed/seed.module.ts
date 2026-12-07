import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Achievement,
  Lesson,
  Plan,
  Resource,
  Review,
  Schedule,
  User,
  UserRole,
} from '../entities';
import { SeedService } from './seed.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Schedule,
      Lesson,
      Review,
      Resource,
      Plan,
      Achievement,
    ]),
  ],
  providers: [SeedService],
})
export class SeedModule {}
