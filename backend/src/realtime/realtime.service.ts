import { Injectable } from '@nestjs/common';
import { RealtimeGateway } from './realtime.gateway';

@Injectable()
export class RealtimeService {
  constructor(private readonly gateway: RealtimeGateway) {}

  /**
   * 推送给指定用户。
   * 用户房间名就是 userId。
   */
  async notify(userId: string, event: string, payload: any) {
    this.gateway.sendToUser(userId, event, payload);
  }

  /** 广播给所有人 */
  broadcast(event: string, payload: any) {
    this.gateway.broadcastAll(event, payload);
  }
}
