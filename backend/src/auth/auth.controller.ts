import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsEnum, IsString, MinLength } from 'class-validator';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { UserRole } from '../entities';
class LoginDto {
  @IsString()
  username: string;

  @IsString()
  @MinLength(1)
  password: string;
}

class RegisterDto extends LoginDto {
  @IsString()
  displayName: string;

  @IsEnum(UserRole)
  role: UserRole;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.username, dto.password);
  }

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(
      dto.username,
      dto.password,
      dto.displayName,
      dto.role,
    );
  }

  /** 校验当前 token */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@Req() req: any) {
    return this.auth.sanitize(req.user);
  }

  /** 免密快捷登录：手机端一点即进 */
  @Post('quick-login')
  quickLogin(@Body() dto: { role: UserRole }) {
    if (!dto?.role) throw new UnauthorizedException('缺少角色参数');
    return this.auth.quickLogin(dto.role);
  }

  /** 查询是否启用了快捷登录（前端据此决定是否显示免密入口） */
  @Get('config')
  config() {
    return { quickLogin: process.env.QUICK_LOGIN === '1' };
  }
}
