import { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { ServerOptions } from 'socket.io';
import type { AppConfig } from '../../config/app-config';

/** Applies the same CORS allow-list as the REST API to Socket.IO. */
export class SocketAdapter extends IoAdapter {
  constructor(app: INestApplicationContext, private readonly config: Pick<AppConfig, 'CORS_ORIGINS'>) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions) {
    // Phones only ever send small messages, so anything large is refused outright.
    return super.createIOServer(port, { ...options, maxHttpBufferSize: 16_000, cors: { origin: this.config.CORS_ORIGINS, credentials: true } } as ServerOptions);
  }
}
