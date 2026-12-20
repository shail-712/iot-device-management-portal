import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { SocketService } from '../../core/socket.service';
import { KpiCardComponent } from './kpi-card.component';
import { StatsService } from './stats.service';
import { StatusChartComponent } from './status-chart.component';
import { TypeChartComponent } from './type-chart.component';

// Fleet health at a glance (PRD F8, F9, F13): 4 KPI cards, then the donut and the bar chart.
// Every role sees all of it, Total Users included.
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    KpiCardComponent,
    StatusChartComponent,
    TypeChartComponent,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    RouterLink,
  ],
  template: `
    <div class="header">
      <h1>Dashboard</h1>
      <span class="live"><span class="pulse"></span>Live</span>
    </div>
    <div class="progress">
      @if (loading() && !s()) {
        <mat-progress-bar mode="indeterminate" />
      }
    </div>

    <div class="kpis">
      <app-kpi-card
        label="Total Devices"
        icon="sensors"
        link="/devices"
        [value]="s()?.total ?? null"
      />
      <app-kpi-card
        label="Online"
        icon="wifi"
        color="#059669"
        link="/devices"
        [queryParams]="{ status: 'online' }"
        [value]="s()?.online ?? null"
      />
      <app-kpi-card
        label="Offline"
        icon="wifi_off"
        color="#DC2626"
        link="/devices"
        [queryParams]="{ status: 'offline' }"
        [value]="s()?.offline ?? null"
      />
      <app-kpi-card
        label="Total Users"
        icon="group"
        link="/users"
        [value]="s()?.totalUsers ?? null"
      />
    </div>

    @if (s()?.total === 0) {
      <div class="empty">
        <mat-icon>sensors_off</mat-icon>
        <p>No devices yet. The charts appear once there are devices.</p>
        <a mat-stroked-button routerLink="/devices">Open Devices</a>
      </div>
    } @else {
      <div class="charts">
        <app-status-chart [online]="s()?.online ?? 0" [offline]="s()?.offline ?? 0" />
        <app-type-chart [byType]="s()?.byType ?? null" />
      </div>
    }
  `,
  styles: `
    .header {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 16px;
    }
    h1 {
      margin: 0;
      font-size: 24px;
    }
    .live {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 10px;
      border-radius: 999px;
      background: #d1fae5;
      color: #059669;
      font-size: 12px;
      font-weight: 600;
    }
    .pulse {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #059669;
      animation: pulse 1.5s ease-in-out infinite;
    }
    @keyframes pulse {
      50% {
        opacity: 0.3;
      }
    }
    .progress {
      height: 4px;
      margin-bottom: 8px;
    }
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 48px;
      background: #fff;
      border-radius: 8px;
      color: #555;
    }
    .empty mat-icon {
      width: 40px;
      height: 40px;
      font-size: 40px;
    }
    .empty p {
      margin: 0;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 24px;
      margin-bottom: 24px;
    }
    .charts {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
    }
  `,
})
export class DashboardComponent implements OnInit {
  private readonly statsService = inject(StatsService);
  private readonly snackBar = inject(MatSnackBar);
  readonly s = this.statsService.stats;
  readonly loading = signal(false);

  constructor() {
    // Listen before loading, so no update can slip through between the two.
    this.statsService.liveUpdates().pipe(takeUntilDestroyed()).subscribe();
    // Updates sent while the connection was down are lost: load the numbers again (PRD §6).
    inject(SocketService)
      .reconnected.pipe(takeUntilDestroyed())
      .subscribe(() => this.load());
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.statsService.load().subscribe({
      next: () => this.loading.set(false),
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.snackBar
          .open(err.error?.message ?? 'Could not load the dashboard', 'Retry', { duration: 3000 })
          .onAction()
          .subscribe(() => this.load());
      },
    });
  }
}
