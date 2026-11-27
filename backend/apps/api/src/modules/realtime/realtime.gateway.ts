import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { rooms, SOCKET_EVENTS, SOCKET_NAMESPACE } from '@tablesync/contracts';
import type { Server, Socket } from 'socket.io';
import { PrincipalLoader } from '../../common/auth/principal-loader.service';
import type { Principal } from '../../common/auth/principal';
import { TokenService } from '../../common/auth/token.service';
import { REALTIME_TOPIC, SESSION_CLOSED_TOPIC, STAFF_ACCESS_CHANGED_TOPIC, type RealtimeMessage } from '../../common/events/domain-events.service';
import { FloorService } from '../floor/floor.service';
import { RealtimeRepository } from './realtime.repository';

/** Long enough for the last events about a closed table to reach its guests' screens. */
const CLOSED_SESSION_GRACE_MS = 5000;

/**
 * Pushes domain events to the screens that need them. The handshake carries a staff or guest access token, and the
 * server alone decides which rooms a socket joins: clients can never subscribe to someone else's restaurant.
 * Events are only hints (they carry ids); REST stays the source of truth, so a missed event is repaired by refetching.
 */
@WebSocketGateway({ namespace: SOCKET_NAMESPACE })
export class RealtimeGateway implements OnGatewayConnection {
  private readonly logger = new Logger(RealtimeGateway.name);
  @WebSocketServer() private readonly server!: Server;

  constructor(
    private readonly tokens: TokenService,
    private readonly principals: PrincipalLoader,
    private readonly repo: RealtimeRepository,
    private readonly floor: FloorService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    const token = (client.handshake.auth as { token?: unknown } | undefined)?.token;
    const principal = typeof token === 'string' ? await this.authenticate(token) : null;
    if (!principal) {
      client.disconnect(true);
      return;
    }
    const joined = await this.roomsFor(principal);
    if (principal.kind === 'staff') client.data.userId = principal.userId;
    await client.join(joined);
    client.emit(SOCKET_EVENTS.CONNECTED, { kind: principal.kind, rooms: joined });
  }

  @OnEvent(REALTIME_TOPIC)
  forward(message: RealtimeMessage): void {
    this.server.to(message.rooms).emit(message.event, message.data);
  }

  /**
   * Rooms are decided when a socket connects, so a person whose role changed or who was removed would keep receiving
   * their old restaurant's events. Dropping their sockets forces a reconnect, which re-evaluates the rooms.
   */
  @OnEvent(STAFF_ACCESS_CHANGED_TOPIC)
  async dropSockets(event: { userId: string }): Promise<void> {
    for (const socket of await this.server.fetchSockets()) {
      if ((socket.data as { userId?: string }).userId === event.userId) socket.disconnect(true);
    }
  }

  /** A closed table's guests stop hearing about it, shortly after being told. */
  @OnEvent(SESSION_CLOSED_TOPIC)
  dropSession({ sessionId }: { sessionId: string }): void {
    setTimeout(() => this.server.in(rooms.session(sessionId)).disconnectSockets(true), CLOSED_SESSION_GRACE_MS).unref();
  }

  private async authenticate(token: string): Promise<Principal | null> {
    try {
      const staff = await this.tokens.verifyStaff(token);
      if (staff) return await this.principals.staff(staff.userId);
      const guest = await this.tokens.verifyGuest(token);
      return guest ? await this.principals.guest(guest.guestId, guest.sessionId) : null;
    } catch (err) {
      this.logger.warn(`Socket authentication failed: ${(err as Error).message}`);
      return null;
    }
  }

  private async roomsFor(principal: Principal): Promise<string[]> {
    if (principal.kind === 'guest') {
      const { branchId } = await this.floor.locateSession(principal.sessionId);
      return [rooms.session(principal.sessionId), rooms.branchMenu(branchId)];
    }
    const { branches, stations } = await this.repo.branchesAndStations(principal.memberships.map((m) => m.restaurantId));
    return branches.flatMap((b) => [
      rooms.branchFloor(b.id), rooms.branchMenu(b.id),
      ...stations.filter((s) => s.restaurantId === b.restaurantId).map((s) => rooms.branchStation(b.id, s.id)),
    ]);
  }
}
