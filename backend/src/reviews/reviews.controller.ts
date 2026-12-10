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
import { IsArray, IsNumber, IsObject, IsOptional, IsString } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ReviewsService } from './reviews.service';

class ReviewDto {
  @IsString()
  date: string;

  @IsOptional()
  @IsString()
  lessonId?: string;

  @IsOptional()
  @IsObject()
  scores?: Record<string, number>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  comment?: string;

  @IsOptional()
  @IsString()
  teacherNote?: string;

  @IsOptional()
  @IsNumber()
  rating?: number;
}

@Controller('reviews')
@UseGuards(JwtAuthGuard)
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  /** 评语预设（打分维度 + 标签选项） */
  @Get('presets')
  presets() {
    return this.reviews.presets();
  }

  @Get()
  list(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reviews.list(req.user.id, from, to);
  }

  @Get('export')
  export(@Req() req: any) {
    return this.reviews.export(req.user.id);
  }

  @Post('import')
  import(@Req() req: any, @Body() body: any) {
    return this.reviews.import(req.user.id, body);
  }

  @Post()
  create(@Req() req: any, @Body() dto: ReviewDto) {
    return this.reviews.create(req.user.id, dto);
  }

  @Get(':id')
  get(@Req() req: any, @Param('id') id: string) {
    return this.reviews.get(id, req.user.id);
  }

  @Patch(':id')
  update(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: Partial<ReviewDto>,
  ) {
    return this.reviews.update(id, req.user.id, dto);
  }

  @Post(':id/acknowledge')
  acknowledge(@Req() req: any, @Param('id') id: string) {
    return this.reviews.acknowledge(id, req.user.id);
  }

  @Post(':id/archive')
  archive(@Req() req: any, @Param('id') id: string) {
    return this.reviews.archive(id, req.user.id);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.reviews.remove(id, req.user.id);
  }
}
