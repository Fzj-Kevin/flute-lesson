import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User, UserRole } from '../entities';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly jwt: JwtService,
  ) {}

  /** 注册 */
  async register(
    username: string,
    password: string,
    displayName: string,
    role: UserRole,
  ): Promise<User> {
    const exists = await this.users.findOne({ where: { username } });
    if (exists) throw new UnauthorizedException('用户名已存在');

    const user = this.users.create({
      username,
      displayName,
      role,
      passwordHash: await bcrypt.hash(password, 10),
      avatarColor: role === UserRole.TEACHER ? '#0ea5e9' : '#f59e0b',
    });
    return this.users.save(user);
  }

  /** 登录 */
  async login(username: string, password: string) {
    const user = await this.users.findOne({ where: { username } });
    if (!user) throw new UnauthorizedException('用户名或密码错误');

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('用户名或密码错误');

    const payload = { sub: user.id, username: user.username, role: user.role };
    return {
      token: await this.jwt.signAsync(payload),
      user: this.sanitize(user),
    };
  }

  /** 校验 token 并返回用户 */
  async validateToken(token: string): Promise<User> {
    try {
      const payload = await this.jwt.verifyAsync(token);
      const user = await this.users.findOne({ where: { id: payload.sub } });
      if (!user) throw new UnauthorizedException();
      return user;
    } catch {
      throw new UnauthorizedException('登录已过期，请重新登录');
    }
  }

  /**
   * 免密快捷登录（仅当 QUICK_LOGIN=1 时可用）。
   * 该 App 只有师生两人使用，为手机端提供「一点即进」的体验，
   * 不便在手机上输入密码。生产环境如需关闭，移除 QUICK_LOGIN 即可。
   */
  async quickLogin(role: UserRole) {
    if (process.env.QUICK_LOGIN !== '1') {
      throw new UnauthorizedException('快捷登录未启用');
    }
    const user = await this.users.findOne({ where: { role } });
    if (!user) throw new UnauthorizedException('账号不存在');

    const payload = { sub: user.id, username: user.username, role: user.role };
    return {
      token: await this.jwt.signAsync(payload),
      user: this.sanitize(user),
    };
  }

  /** 去掉敏感字段 */
  sanitize(user: User) {
    const { passwordHash, ...rest } = user;
    return rest;
  }
}
