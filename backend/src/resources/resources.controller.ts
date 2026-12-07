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
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ResourcesService } from './resources.service';

class ResourceDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsIn(['score', 'book', 'website', 'audio', 'video'])
  kind?: 'score' | 'book' | 'website' | 'audio' | 'video';

  @IsOptional()
  @IsString()
  composer?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  url?: string;

  @IsOptional()
  @IsString()
  notation?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  difficulty?: number;

  @IsOptional()
  @IsString()
  tags?: string;
}

@Controller('resources')
@UseGuards(JwtAuthGuard)
export class ResourcesController {
  constructor(private readonly resources: ResourcesService) {}

  @Get()
  list(@Query('kind') kind?: string) {
    return this.resources.list(kind);
  }

  @Get('export')
  export() {
    return this.resources.export();
  }

  @Post('import')
  import(@Body() body: any) {
    return this.resources.import(body);
  }

  @Post()
  create(@Req() req: any, @Body() dto: ResourceDto) {
    return this.resources.create(req.user.id, dto);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.resources.get(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: Partial<ResourceDto>) {
    return this.resources.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.resources.remove(id);
  }
}
