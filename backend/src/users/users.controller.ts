import {
  Body,
  Controller,
  Get,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('partner')
  async partner(@Req() req: any) {
    const partner = await this.users.findPartner(req.user.id);
    if (!partner) return null;
    const { passwordHash, ...rest } = partner;
    return rest;
  }

  @Patch('me')
  updateMe(
    @Req() req: any,
    @Body() dto: { displayName?: string; avatarColor?: string },
  ) {
    return this.users.updateProfile(req.user.id, dto ?? {});
  }
}
