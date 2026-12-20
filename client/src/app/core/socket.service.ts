import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Socket, io } from 'socket.io-client';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

/** Server -> client events (architecture.md §7). */
export type ServerEvent =
  'device:created' | 'device:updated' | 'device:deleted' | 'device:status' | 'stats:update';

// The app's one Socket.IO connection (PRD §7 risk: "use one SocketService").
// ShellComponent opens it after login and closes it on logout; pages listen with on().
@Injectable({ providedIn: 'root' })
export class SocketService {
  private readonly auth = inject(AuthService);
  private socket: Socket | null = null;

  connect(): Socket {
    if (!this.socket) {
      this.socket = io(environment.socketUrl, {
        // A function, so each reconnect sends the token we have now, not the one from the start.
        auth: (cb) => cb({ token: this.auth.token }),
      });
      // The server refuses a bad or expired token. Phase 5 turns this into a logout.
      this.socket.on('connect_error', (err) => console.warn('Live updates:', err.message));
    }
    return this.socket;
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
  }

  /** A stream of one event. Unsubscribing (e.g. takeUntilDestroyed) removes the listener. */
  on<T>(event: ServerEvent): Observable<T> {
    return new Observable<T>((subscriber) => {
      const socket = this.connect();
      const handler = (data: T) => subscriber.next(data);
      socket.on(event, handler);
      return () => socket.off(event, handler);
    });
  }
}
