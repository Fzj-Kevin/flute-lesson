import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Message, User, UserRole } from '../entities';
import { RealtimeService } from '../realtime/realtime.service';

@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message) private readonly messages: Repository<Message>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly realtime: RealtimeService,
  ) {}

  /** 我发的 + 对方发给我的 */
  async list(userId: string) {
    const messages = await this.messages.find({
      where: [{ fromUserId: userId }, { toUserId: userId }],
      order: { createdAt: 'DESC' },
    });
    return messages;
  }

  async send(userId: string, content: string) {
    const teacher = await this.findTeacher();
    const toUserId =
      userId === teacher.id ? await this.resolveStudentId() : teacher.id;

    const message = this.messages.create({
      fromUserId: userId,
      toUserId,
      content,
      read: false,
    });
    const saved = await this.messages.save(message);

    // 实时推给对方
    await this.realtime.notify(toUserId, 'message:new', saved);
    return saved;
  }

  async markRead(userId: string) {
    await this.messages.update({ toUserId: userId, read: false }, { read: true });
    return { ok: true };
  }

  async pin(id: string, pinned: boolean) {
    const message = await this.messages.findOne({ where: { id } });
    if (!message) return { ok: false };
    message.pinned = pinned;
    await this.messages.save(message);
    return { ok: true };
  }

  async remove(userId: string, id: string) {
    await this.messages.delete({ id, fromUserId: userId });
    return { ok: true };
  }

  /** 未读数量 */
  async unreadCount(userId: string) {
    const count = await this.messages.count({
      where: { toUserId: userId, read: false },
    });
    return { count };
  }

  async findTeacher(): Promise<User> {
    const teacher = await this.users.findOne({ where: { role: UserRole.TEACHER } });
    if (!teacher) throw new Error('未找到老师账号');
    return teacher;
  }

  private studentId: string | null = null;

  async resolveStudentId(): Promise<string> {
    if (this.studentId) return this.studentId;
    const student = await this.users.findOne({
      where: { role: UserRole.STUDENT },
    });
    if (!student) throw new Error('未找到学生账号');
    this.studentId = student.id;
    return student.id;
  }
}
