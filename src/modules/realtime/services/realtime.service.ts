import { Injectable, Logger } from '@nestjs/common';
import { Server } from 'socket.io';

@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);
  private io: Server | null = null;

  async initializeRealtime(httpServer: any) {
    if (this.io) {
      return;
    }

    this.io = new Server(httpServer, {
      cors: {
        origin: '*',
        methods: ['GET', 'POST'],
      },
    });

    this.io.on('connection', (socket) => {
      this.logger.log(`A user connected: ${socket.id}`);
      this.io?.emit('connections-changed', this.getConnections());

      socket.on('disconnect', () => {
        this.logger.log(`User disconnected: ${socket.id}`);
        this.io?.emit('connections-changed', this.getConnections());
      });
    });
  }

  emit(eventName: string, eventData: unknown) {
    this.io?.emit(eventName, eventData);
  }

  getConnections() {
    const data: Record<string, string | undefined> = {};

    if (!this.io) {
      return data;
    }

    for (const [socketId, socket] of this.io.sockets.sockets) {
      data[socketId] = socket.handshake.auth.userId;
    }

    return data;
  }
}
