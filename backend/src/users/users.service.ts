import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User, UserRole } from '../entities';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async list() {
    return this.users.find();
  }

  async findById(id: string) {
    return this.users.findOne({ where: { id } });
  }

  async findTeacher(): Promise<User> {
    return this.users.findOne({ where: { role: UserRole.TEACHER } });
  }

  async findStudent(): Promise<User> {
    return this.users.findOne({ where: { role: UserRole.STUDENT } });
  }

  /** 对手方（两人互为对手） */
  async findPartner(userId: string): Promise<User> {
    const me = await this.findById(userId);
    const role = me?.role === UserRole.TEACHER ? UserRole.STUDENT : UserRole.TEACHER;
    return this.users.findOne({ where: { role } });
  }

  async updateProfile(id: string, data: { displayName?: string; avatarColor?: string }) {
    const user = await this.findById(id);
    if (!user) return null;
    if (data.displayName) user.displayName = data.displayName;
    if (data.avatarColor) user.avatarColor = data.avatarColor;
    await this.users.save(user);
    const { passwordHash, ...rest } = user;
    return rest;
  }
}
