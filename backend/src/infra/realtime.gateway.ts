import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Canal de tiempo real (Socket.IO).
 * - Room `user:{id}`: notificaciones personales.
 * - Room `project:{id}`: cambios en tableros/backlog del proyecto.
 */
@WebSocketGateway({ cors: { origin: true, credentials: true } })
export class RealtimeGateway implements OnGatewayConnection {
  @WebSocketServer() server!: Server;
  private log = new Logger(RealtimeGateway.name);

  constructor(
    private jwt: JwtService,
    private config: ConfigService,
    private prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ??
        (client.handshake.headers.authorization ?? '').replace('Bearer ', '');
      const payload = await this.jwt.verifyAsync<{ sub: string }>(token, {
        secret: this.config.getOrThrow('JWT_ACCESS_SECRET'),
      });
      client.data.userId = payload.sub;
      await client.join(`user:${payload.sub}`);
    } catch {
      client.disconnect(true);
    }
  }

  @SubscribeMessage('project:join')
  async joinProject(@ConnectedSocket() client: Socket, @MessageBody() projectId: string) {
    const userId = client.data.userId as string | undefined;
    if (!userId || typeof projectId !== 'string') return { ok: false };
    const member = await this.prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId } },
    });
    if (!member) return { ok: false };
    await client.join(`project:${projectId}`);
    return { ok: true };
  }

  @SubscribeMessage('project:leave')
  async leaveProject(@ConnectedSocket() client: Socket, @MessageBody() projectId: string) {
    await client.leave(`project:${projectId}`);
    return { ok: true };
  }

  toProject(projectId: string, event: string, payload: unknown) {
    this.server?.to(`project:${projectId}`).emit(event, payload);
  }

  toUser(userId: string, event: string, payload: unknown) {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }
}
