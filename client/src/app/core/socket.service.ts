import { Injectable, inject, signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';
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
  private readonly lost = signal(false);
  private readonly reconnected$ = new Subject<void>();

  /** True while the connection is down; the shell shows "Reconnecting…" (PRD F10). */
  readonly connectionLost = this.lost.asReadonly();
  /**
   * Fires each time the connection comes back. Events sent while it was down are gone, so
   * pages load their data again (PRD §6: refetch /api/stats and the current device page).
   */
  readonly reconnected = this.reconnected$.asObservable();

  connect(): Socket {
    if (this.socket) return this.socket;
    const socket = io(environment.socketUrl, {
      // A function, so each reconnect sends the token we have now, not the one from the start.
      auth: (cb) => cb({ token: this.auth.token }),
    });
    let connectedBefore = false;
    socket.on('connect', () => {
      this.lost.set(false);
      if (connectedBefore) this.reconnected$.next();
      connectedBefore = true;
    });
    // Socket.IO retries by itself after a network drop or a server restart.
    socket.on('disconnect', () => this.lost.set(true));
    socket.on('connect_error', (err) => {
      // The server refused the token (expired, or the account was deleted): it will not retry,
      // so end the session like a 401 from the API does (PRD §6).
      if (err.message === 'Unauthorized') return this.auth.logout();
      this.lost.set(true); // server unreachable; Socket.IO keeps trying
    });
    this.socket = socket;
    return socket;
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.lost.set(false);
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
