import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MessagesService } from './messages.service';

class MessageDto {
  @IsString()
  content: string;
}

@Controller('messages')
@UseGuards(JwtAuthGuard)
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get()
  list(@Req() req: any) {
    return this.messages.list(req.user.id);
  }

  @Get('unread-count')
  unreadCount(@Req() req: any) {
    return this.messages.unreadCount(req.user.id);
  }

  @Post()
  send(@Req() req: any, @Body() dto: MessageDto) {
    return this.messages.send(req.user.id, dto.content);
  }

  @Post('mark-read')
  markRead(@Req() req: any) {
    return this.messages.markRead(req.user.id);
  }

  @Patch(':id/pin')
  pin(@Param('id') id: string, @Body() dto: { pinned: boolean }) {
    return this.messages.pin(id, !!dto?.pinned);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.messages.remove(req.user.id, id);
  }
}
