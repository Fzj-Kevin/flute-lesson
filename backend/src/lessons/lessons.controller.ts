import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { LessonsService } from './lessons.service';
import { LessonType } from '../entities';

class ScheduleDto {
  @IsInt()
  @Min(0)
  @Max(6)
  weekday: number;

  @IsString()
  startTime: string;

  @IsString()
  endTime: string;

  @IsOptional()
  @IsEnum(LessonType)
  type?: LessonType;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

class LessonDto {
  @IsString()
  date: string;

  @IsOptional()
  @IsEnum(LessonType)
  type?: LessonType;

  @IsOptional()
  @IsString()
  plannedStart?: string;

  @IsOptional()
  @IsString()
  plannedEnd?: string;

  @IsOptional()
  @IsString()
  scheduleId?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsString()
  homework?: string;
}

@Controller('lessons')
@UseGuards(JwtAuthGuard)
export class LessonsController {
  constructor(private readonly lessons: LessonsService) {}

  /* ---------- 课表 ---------- */

  @Get('schedules')
  listSchedules(@Req() req: any) {
    return this.lessons.listSchedules(req.user.id);
  }

  @Post('schedules')
  createSchedule(@Req() req: any, @Body() dto: ScheduleDto) {
    return this.lessons.createSchedule(req.user.id, dto);
  }

  @Patch('schedules/:id')
  updateSchedule(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ScheduleDto,
  ) {
    return this.lessons.updateSchedule(id, req.user.id, dto);
  }

  @Delete('schedules/:id')
  deleteSchedule(@Req() req: any, @Param('id') id: string) {
    return this.lessons.deleteSchedule(id, req.user.id);
  }

  /* ---------- 课程 ---------- */

  @Get()
  list(@Req() req: any, @Query('from') from?: string, @Query('to') to?: string) {
    return this.lessons.listLessons(req.user.id, from, to);
  }

  @Get('today')
  today(@Req() req: any) {
    return this.lessons.today(req.user.id);
  }

  @Post('generate-week')
  generateWeek(@Req() req: any, @Body() body: { weekStart?: string }) {
    return this.lessons.generateWeek(
      req.user.id,
      body?.weekStart ?? this.lessons.weekStartString(),
    );
  }

  @Post()
  create(@Req() req: any, @Body() dto: LessonDto) {
    return this.lessons.createLesson(req.user.id, dto);
  }

  @Get(':id')
  get(@Req() req: any, @Param('id') id: string) {
    return this.lessons.getLesson(id, req.user.id);
  }

  @Patch(':id')
  update(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: Partial<LessonDto> & { status?: string },
  ) {
    return this.lessons.updateLesson(id, req.user.id, dto);
  }

  @Post(':id/start')
  start(@Req() req: any, @Param('id') id: string) {
    return this.lessons.startLesson(id, req.user.id);
  }

  @Post(':id/end')
  end(@Req() req: any, @Param('id') id: string) {
    return this.lessons.endLesson(id, req.user.id);
  }

  @Post(':id/attendance')
  attendance(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { attendance: 'attended' | 'missed' },
  ) {
    return this.lessons.markAttendance(id, req.user.id, body?.attendance);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.lessons.deleteLesson(id, req.user.id);
  }
}
