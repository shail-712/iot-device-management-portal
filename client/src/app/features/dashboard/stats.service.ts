import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SocketService } from '../../core/socket.service';
import { DeviceType } from '../../models/device.model';

/** GET /api/stats and the stats:update event (architecture.md §6 and §7). */
export interface Stats {
  total: number;
  online: number;
  offline: number;
  byType: Record<DeviceType, number>;
  totalUsers: number;
  at?: string; // only on stats:update: when the server counted
}

// Server decides, client obeys: the dashboard never counts devices itself. It loads the
// numbers once, then replaces them with every stats:update the server pushes.
@Injectable({ providedIn: 'root' })
export class StatsService {
  private readonly http = inject(HttpClient);
  private readonly socket = inject(SocketService);
  private readonly current = signal<Stats | null>(null);
  private liveSinceLoad = false;

  /** The latest numbers, or null before the first load. Kept between visits to the dashboard. */
  readonly stats = this.current.asReadonly();

  /** First paint. Skipped if a live update already arrived, since that one is newer. */
  load(): Observable<Stats> {
    this.liveSinceLoad = false;
    return this.http.get<Stats>(`${environment.apiUrl}/stats`).pipe(
      tap((stats) => {
        if (!this.liveSinceLoad) this.current.set(stats);
      }),
    );
  }

  /** Subscribe while the dashboard is open (with takeUntilDestroyed). */
  liveUpdates(): Observable<Stats> {
    return this.socket.on<Stats>('stats:update').pipe(
      tap((stats) => {
        this.liveSinceLoad = true;
        this.current.set(stats);
      }),
    );
  }
}
