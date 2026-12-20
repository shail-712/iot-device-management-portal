import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

// One KPI on the dashboard: icon, label and a big number. The whole card is a link to the
// matching list, e.g. Offline -> /devices?status=offline (PRD F13). 120 px tall (§10).
@Component({
  selector: 'app-kpi-card',
  standalone: true,
  imports: [MatIconModule, RouterLink],
  template: `
    <a class="card" [routerLink]="link()" [queryParams]="queryParams()">
      <mat-icon [style.color]="color()">{{ icon() }}</mat-icon>
      <div>
        <div class="label">{{ label() }}</div>
        <!-- @for re-creates the element when the number changes, so the pop animation replays -->
        @for (v of [value()]; track v) {
          <div class="value">{{ v ?? '-' }}</div>
        }
      </div>
    </a>
  `,
  styles: `
    .card {
      display: flex;
      align-items: center;
      gap: 16px;
      height: 120px;
      box-sizing: border-box;
      padding: 0 24px;
      background: #fff;
      border-radius: 8px;
      color: inherit;
      text-decoration: none;
      transition:
        transform 150ms,
        box-shadow 150ms;
    }
    .card:hover {
      transform: translateY(-2px); /* hover lift (architecture.md §10) */
      box-shadow: 0 2px 8px rgb(2 43 58 / 15%);
    }
    mat-icon {
      width: 40px;
      height: 40px;
      font-size: 40px;
    }
    .label {
      color: #555;
    }
    .value {
      font-size: 32px;
      font-weight: 600;
      animation: pop 200ms ease-out; /* number pop when it changes */
    }
    @keyframes pop {
      50% {
        transform: scale(1.1);
      }
    }
  `,
})
export class KpiCardComponent {
  readonly label = input.required<string>();
  readonly value = input<number | null>(null); // null = still loading, shown as "-"
  readonly icon = input.required<string>();
  readonly color = input('#1F7A8C');
  readonly link = input.required<string>();
  readonly queryParams = input<Record<string, string> | null>(null);
}
