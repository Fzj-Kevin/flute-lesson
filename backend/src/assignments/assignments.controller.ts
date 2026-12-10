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
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AssignmentsService } from './assignments.service';

class AssignmentDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  dueDate?: string | null;

  @IsOptional()
  @IsString()
  lessonId?: string | null;
}

class StatusDto {
  @IsString()
  status: 'pending' | 'done';
}

class PracticeDto {
  @IsString()
  date: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  minutes: number;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  assignmentId?: string | null;
}

@Controller('assignments')
@UseGuards(JwtAuthGuard)
export class AssignmentsController {
  constructor(private readonly assignments: AssignmentsService) {}

  /* ---------- 作业 ---------- */

  @Get()
  list(@Req() req: any) {
    return this.assignments.list(req.user.id);
  }

  @Post()
  create(@Req() req: any, @Body() dto: AssignmentDto) {
    return this.assignments.create(req.user.id, dto);
  }

  @Patch(':id/status')
  status(@Req() req: any, @Param('id') id: string, @Body() dto: StatusDto) {
    return this.assignments.updateStatus(req.user.id, id, dto.status);
  }

  @Post(':id/seen')
  seen(@Req() req: any, @Param('id') id: string) {
    return this.assignments.markSeen(req.user.id, id);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.assignments.remove(req.user.id, id);
  }

  /* ---------- 练功记录 ---------- */

  @Get('practice')
  listPractice(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.assignments.listLogs(req.user.id, from, to);
  }

  @Post('practice')
  record(@Req() req: any, @Body() dto: PracticeDto) {
    return this.assignments.recordPractice(req.user.id, dto);
  }

  @Delete('practice/:id')
  removePractice(@Req() req: any, @Param('id') id: string) {
    return this.assignments.removeLog(req.user.id, id);
  }

  @Patch('practice/:id')
  updatePractice(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: { minutes?: number; note?: string; date?: string },
  ) {
    return this.assignments.updateLog(req.user.id, id, dto ?? {});
  }
}
