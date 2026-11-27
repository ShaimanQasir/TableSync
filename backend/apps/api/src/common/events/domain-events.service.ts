import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { SocketEventName } from '@tablesync/contracts';
import { PrismaService } from '../../database/prisma.service';

export const REALTIME_TOPIC = 'realtime.broadcast';
/** Published after a staff member's role is changed or removed: their live sockets must be dropped. */
export const STAFF_ACCESS_CHANGED_TOPIC = 'staff.access_changed';
/** Published after a table's session is closed: whatever its guests still have open must end. */
export const SESSION_CLOSED_TOPIC = 'session.closed';

export interface RealtimeMessage {
  event: SocketEventName;
  rooms: string[];
  data: unknown;
}

/** Publishes in-process events strictly after the surrounding transaction commits (never for rolled-back work). */
@Injectable()
export class DomainEvents {
  constructor(
    private readonly emitter: EventEmitter2,
    private readonly prisma: PrismaService,
  ) {}

  emit<T>(topic: string, payload: T): void {
    this.prisma.afterCommit(() => void this.emitter.emit(topic, payload));
  }

  broadcast(event: SocketEventName, rooms: string[], data: unknown): void {
    this.emit<RealtimeMessage>(REALTIME_TOPIC, { event, rooms, data });
  }
}
