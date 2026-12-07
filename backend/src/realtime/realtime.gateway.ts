import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: { origin: true, credentials: true },
  namespace: '/realtime',
})
export class RealtimeGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(RealtimeGateway.name);

  handleConnection(client: Socket) {
    // 客户端连接时带上 userId，加入个人房间
    const userId = client.handshake.query?.userId as string;
    if (userId) {
      client.join(userId);
      this.logger.log(`客户端 ${client.id} 加入房间 ${userId}`);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`客户端 ${client.id} 断开`);
  }

  /** 客户端可主动请求自己的提醒 */
  @SubscribeMessage('remind:request')
  handleRemindRequest(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: any,
  ) {
    const userId = client.handshake.query?.userId as string;
    if (userId) {
      client.join(userId);
    }
    return { ok: true };
  }

  sendToUser(userId: string, event: string, payload: any) {
    try {
      this.server?.to(userId).emit(event, payload);
    } catch (err) {
      this.logger.error(`推送失败 ${event}: ${err}`);
    }
  }

  broadcastAll(event: string, payload: any) {
    try {
      this.server?.emit(event, payload);
    } catch (err) {
      this.logger.error(`广播失败 ${event}: ${err}`);
    }
  }
}
