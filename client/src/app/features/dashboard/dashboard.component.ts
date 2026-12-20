import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatSnackBar } from '@angular/material/snack-bar';
import { KpiCardComponent } from './kpi-card.component';
import { StatsService } from './stats.service';
import { StatusChartComponent } from './status-chart.component';
import { TypeChartComponent } from './type-chart.component';

// Fleet health at a glance (PRD F8, F9, F13): 4 KPI cards, then the donut and the bar chart.
// Every role sees all of it, Total Users included.
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [KpiCardComponent, StatusChartComponent, TypeChartComponent],
  template: `
    <div class="header">
      <h1>Dashboard</h1>
      <span class="live"><span class="pulse"></span>Live</span>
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

    <div class="charts">
      <app-status-chart [online]="s()?.online ?? 0" [offline]="s()?.offline ?? 0" />
      <app-type-chart [byType]="s()?.byType ?? null" />
    </div>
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
    @media (prefers-reduced-motion: reduce) {
      .pulse {
        animation: none;
      }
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

  constructor() {
    // Listen before loading, so no update can slip through between the two.
    this.statsService.liveUpdates().pipe(takeUntilDestroyed()).subscribe();
  }

  ngOnInit(): void {
    this.statsService.load().subscribe({
      error: (err: HttpErrorResponse) =>
        this.snackBar.open(err.error?.message ?? 'Could not load the dashboard', 'Close', {
          duration: 3000,
        }),
    });
  }
}
