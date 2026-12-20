import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleChange, MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { ActivatedRoute } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, switchMap, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth.service';
import { SocketService } from '../../core/socket.service';
import {
  DEVICE_STATUSES,
  DEVICE_TYPES,
  Device,
  DeviceStatus,
  DeviceStatusEvent,
  DeviceType,
} from '../../models/device.model';
import { AssignDialogComponent, AssignDialogData } from './assign-dialog.component';
import { DeviceFormDialogComponent, DeviceFormDialogData } from './device-form-dialog.component';
import { DeviceService } from './device.service';

const BASE_COLUMNS = [
  'status',
  'name',
  'serialNumber',
  'type',
  'location',
  'assignedTo',
  'lastSeen',
];
const FLASH_MS = 600; // a row changed by a live event is highlighted this long (architecture.md §10)

@Component({
  selector: 'app-devices-page',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTableModule,
  ],
  template: `
    <div class="header">
      <h1>Devices</h1>
      @if (auth.isAdmin()) {
        <button mat-flat-button color="primary" (click)="openForm()">
          <mat-icon>add</mat-icon>Add device
        </button>
      }
    </div>

    <form class="filters" [formGroup]="filters">
      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="search">
        <mat-label>Search name or serial</mat-label>
        <mat-icon matPrefix>search</mat-icon>
        <input matInput formControlName="q" maxlength="50" />
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Status</mat-label>
        <mat-select formControlName="status">
          <mat-option value="">All</mat-option>
          @for (s of statuses; track s) {
            <mat-option [value]="s">{{ s }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Type</mat-label>
        <mat-select formControlName="type">
          <mat-option value="">All</mat-option>
          @for (t of types; track t) {
            <mat-option [value]="t">{{ t }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      @if (showDemo()) {
        <button mat-stroked-button type="button" (click)="simulateAll(true)">
          Take all offline
        </button>
        <button mat-stroked-button type="button" (click)="simulateAll(false)">
          Bring all online
        </button>
      }
    </form>

    <div class="progress">
      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      }
    </div>
    <table mat-table [dataSource]="devices()" [trackBy]="trackById">
      <ng-container matColumnDef="status">
        <th mat-header-cell *matHeaderCellDef>Status</th>
        <td mat-cell *matCellDef="let d">
          <!-- Colour plus a text label, so status never depends on colour alone -->
          <span class="status"><span class="dot" [class]="d.status"></span>{{ d.status }}</span>
        </td>
      </ng-container>
      <ng-container matColumnDef="name">
        <th mat-header-cell *matHeaderCellDef>Name</th>
        <td mat-cell *matCellDef="let d">{{ d.name }}</td>
      </ng-container>
      <ng-container matColumnDef="serialNumber">
        <th mat-header-cell *matHeaderCellDef>Serial</th>
        <td mat-cell *matCellDef="let d">{{ d.serialNumber }}</td>
      </ng-container>
      <ng-container matColumnDef="type">
        <th mat-header-cell *matHeaderCellDef>Type</th>
        <td mat-cell *matCellDef="let d">{{ d.type }}</td>
      </ng-container>
      <ng-container matColumnDef="location">
        <th mat-header-cell *matHeaderCellDef>Location</th>
        <td mat-cell *matCellDef="let d">{{ d.location || '-' }}</td>
      </ng-container>
      <ng-container matColumnDef="assignedTo">
        <th mat-header-cell *matHeaderCellDef>Assigned to</th>
        <td mat-cell *matCellDef="let d">{{ d.assignedTo?.name ?? 'Unassigned' }}</td>
      </ng-container>
      <ng-container matColumnDef="lastSeen">
        <th mat-header-cell *matHeaderCellDef>Last seen</th>
        <td mat-cell *matCellDef="let d">
          {{ d.lastSeen ? (d.lastSeen | date: 'dd MMM yyyy, HH:mm') : 'Never' }}
        </td>
      </ng-container>
      <ng-container matColumnDef="simulate">
        <th mat-header-cell *matHeaderCellDef class="simulate">Simulate</th>
        <td mat-cell *matCellDef="let d" class="simulate">
          <!-- On = the device may be online; off = switched off, its heartbeats are ignored -->
          <mat-slide-toggle
            [checked]="!d.simulatedDown"
            [aria-label]="'Simulate ' + d.name"
            (change)="simulate(d, $event)"
          />
        </td>
      </ng-container>
      <ng-container matColumnDef="actions">
        <th mat-header-cell *matHeaderCellDef></th>
        <td mat-cell *matCellDef="let d" class="actions">
          <button mat-icon-button aria-label="Assign device" (click)="openAssign(d)">
            <mat-icon>person_add</mat-icon>
          </button>
          <button mat-icon-button aria-label="Edit device" (click)="openForm(d)">
            <mat-icon>edit</mat-icon>
          </button>
          <button mat-icon-button aria-label="Delete device" (click)="remove(d)">
            <mat-icon>delete</mat-icon>
          </button>
        </td>
      </ng-container>
      <tr mat-header-row *matHeaderRowDef="columns()"></tr>
      <tr
        mat-row
        *matRowDef="let row; columns: columns()"
        [class.flash]="flashing().has(row._id)"
      ></tr>
    </table>
    @if (!loading() && !failed() && devices().length === 0) {
      <div class="empty">
        <mat-icon>sensors_off</mat-icon>
        @if (hasFilters()) {
          <p>No devices match these filters.</p>
          <button mat-stroked-button (click)="filters.reset()">Clear filters</button>
        } @else {
          <p>No devices yet.</p>
          @if (auth.isAdmin()) {
            <button mat-flat-button color="primary" (click)="openForm()">Add device</button>
          }
        }
      </div>
    }
    <mat-paginator
      [length]="total()"
      [pageSize]="pageSize"
      [pageIndex]="page() - 1"
      [hidePageSize]="true"
      (page)="onPage($event)"
    />
  `,
  styles: `
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;
    }
    h1 {
      margin: 0;
      font-size: 24px;
    }
    .filters {
      display: flex;
      gap: 16px;
      margin-bottom: 16px;
    }
    .search {
      flex: 1;
    }
    .filters button {
      align-self: center;
      height: 36px;
    }
    th.simulate,
    td.simulate {
      width: 96px;
    }
    tr.flash td {
      animation: row-flash 600ms ease-out;
    }
    @keyframes row-flash {
      from {
        background: #bfdbf7;
      }
      to {
        background: transparent;
      }
    }
    table {
      border-radius: 8px 8px 0 0;
      overflow: hidden;
    }
    mat-paginator {
      border-radius: 0 0 8px 8px;
    }
    .status {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      transition: background-color 300ms; /* fades red <-> green (architecture.md §10) */
    }
    .dot.online {
      background: #059669;
    }
    .dot.offline {
      background: #dc2626;
    }
    .actions {
      text-align: right;
      white-space: nowrap;
    }
    .progress {
      height: 4px; /* reserved, so the table doesn't jump when the bar appears */
    }
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 32px;
      background: #fff;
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
  `,
})
export class DevicesPageComponent {
  readonly auth = inject(AuthService);
  private readonly deviceService = inject(DeviceService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly socket = inject(SocketService);

  readonly statuses = DEVICE_STATUSES;
  readonly types = DEVICE_TYPES;
  readonly pageSize = 20; // the server decides the real size; this only labels the paginator

  readonly devices = signal<Device[]>([]);
  readonly total = signal(0);
  readonly page = signal(1); // 1-based, like the API; mat-paginator counts from 0
  readonly loading = signal(false);
  readonly failed = signal(false); // the last load failed: show no "empty" message
  private readonly reload$ = new Subject<void>();
  /** Demo switch: admins only, and only when the server runs with DEMO_MODE=true too. */
  readonly showDemo = computed(() => environment.demoMode && this.auth.isAdmin());
  // The `user` role gets no actions column at all, not just disabled buttons.
  readonly columns = computed(() => [
    ...BASE_COLUMNS,
    ...(this.showDemo() ? ['simulate'] : []),
    ...(this.auth.isAdmin() ? ['actions'] : []),
  ]);
  /** Ids of rows that are flashing right now. */
  readonly flashing = signal<ReadonlySet<string>>(new Set());
  private readonly flashTimers = new Map<string, ReturnType<typeof setTimeout>>();

  readonly filters = inject(FormBuilder).nonNullable.group({
    q: '',
    status: '' as DeviceStatus | '',
    type: '' as DeviceType | '',
  });

  constructor() {
    // Every load goes through here. switchMap drops an older request that is still running,
    // so a slow answer for old filters can never overwrite the answer for the new ones.
    this.reload$
      .pipe(
        tap(() => this.loading.set(true)),
        switchMap(() =>
          this.deviceService.list({ page: this.page(), ...this.filters.getRawValue() }).pipe(
            catchError((err: HttpErrorResponse) => {
              this.loading.set(false);
              this.failed.set(true);
              this.retryToast(err.error?.message ?? 'Could not load devices');
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ items, total }) => {
        // Deleting the last device on the last page leaves it empty: step back one page.
        if (items.length === 0 && this.page() > 1) {
          this.page.update((p) => p - 1);
          return this.load();
        }
        this.devices.set(items);
        this.total.set(total);
        this.loading.set(false);
        this.failed.set(false);
      });

    // Wait 300 ms after the last change, so typing "sensor" sends one request, not six.
    // A new filter always starts again from page 1.
    this.filters.valueChanges.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => {
      this.page.set(1);
      this.load();
    });
    this.listenForLiveUpdates();

    // /devices?status=online|offline, e.g. from a dashboard card (PRD F13). Fires once on
    // open (the first load), and again if only the query changes, e.g. the sidebar link.
    // Any other value is ignored and every device is listed (PRD §6 edge case).
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const status = params.get('status');
        const valid = DEVICE_STATUSES.find((s) => s === status) ?? '';
        this.filters.patchValue({ status: valid }, { emitEvent: false }); // no second load
        this.page.set(1);
        this.load();
      });
  }

  // Server decides, client obeys: rows change only when the server says so (architecture.md §1).
  private listenForLiveUpdates(): void {
    this.socket
      .on<DeviceStatusEvent>('device:status')
      .pipe(takeUntilDestroyed())
      .subscribe(({ id, status, lastSeen, simulatedDown }) =>
        this.patchRow(id, { status, lastSeen, simulatedDown }),
      );
    this.socket
      .on<Device>('device:updated')
      .pipe(takeUntilDestroyed())
      .subscribe((device) => this.patchRow(device._id, device));
    // A new or deleted device can move rows between pages and filters, so ask the server again.
    this.socket
      .on<Device>('device:created')
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.load());
    this.socket
      .on<{ id: string }>('device:deleted')
      .pipe(takeUntilDestroyed())
      .subscribe(({ id }) => {
        if (this.devices().some((d) => d._id === id)) this.load();
      });
    // Events sent while the connection was down are lost: load the page again (PRD §6).
    this.socket.reconnected.pipe(takeUntilDestroyed()).subscribe(() => this.load());
  }

  /** Keeps a row's DOM when its data changes, so the dot can fade and the row can flash. */
  trackById(_index: number, device: Device): string {
    return device._id;
  }

  hasFilters(): boolean {
    const { q, status, type } = this.filters.getRawValue();
    return !!(q.trim() || status || type);
  }

  /** Updates one row in place, if it is on this page, and flashes it. */
  private patchRow(id: string, changes: Partial<Device>): void {
    if (!this.devices().some((d) => d._id === id)) return;
    this.devices.update((list) => list.map((d) => (d._id === id ? { ...d, ...changes } : d)));
    this.flash(id);
  }

  private flash(id: string): void {
    clearTimeout(this.flashTimers.get(id));
    this.flashing.update((ids) => new Set(ids).add(id));
    const timer = setTimeout(() => {
      this.flashTimers.delete(id);
      this.flashing.update((ids) => new Set([...ids].filter((x) => x !== id)));
    }, FLASH_MS);
    this.flashTimers.set(id, timer);
  }

  load(): void {
    this.reload$.next();
  }

  onPage(event: PageEvent): void {
    this.page.set(event.pageIndex + 1);
    this.load();
  }

  openForm(device?: Device): void {
    this.dialog
      .open<DeviceFormDialogComponent, DeviceFormDialogData, boolean>(DeviceFormDialogComponent, {
        width: '480px',
        data: { device },
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.toast(device ? 'Device updated' : 'Device added');
          this.load();
        }
      });
  }

  openAssign(device: Device): void {
    this.dialog
      .open<AssignDialogComponent, AssignDialogData, boolean>(AssignDialogComponent, {
        width: '480px',
        data: { device },
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.toast('Assignment saved');
          this.load();
        }
      });
  }

  remove(device: Device): void {
    if (!confirm(`Delete ${device.name}?`)) return;
    this.deviceService.remove(device._id).subscribe({
      next: () => {
        this.toast('Device deleted');
        this.load();
      },
      error: (err: HttpErrorResponse) => this.toast(err.error?.message ?? 'Could not delete'),
    });
  }

  /** Demo switch for one device. The row itself changes when device:status arrives. */
  simulate(device: Device, event: MatSlideToggleChange): void {
    this.deviceService.simulate(device._id, !event.checked).subscribe({
      error: (err: HttpErrorResponse) => {
        this.toast(err.error?.message ?? 'Could not switch the device');
        event.source.checked = !event.checked; // nothing changed on the server: flip it back
      },
    });
  }

  simulateAll(down: boolean): void {
    this.deviceService.simulateAll(down).subscribe({
      next: ({ updated }) =>
        this.toast(`${updated} device${updated === 1 ? '' : 's'} switched ${down ? 'off' : 'on'}`),
      error: (err: HttpErrorResponse) => this.toast(err.error?.message ?? 'Could not switch'),
    });
  }

  private toast(message: string): void {
    this.snackBar.open(message, 'Close', { duration: 3000 });
  }

  private retryToast(message: string): void {
    this.snackBar
      .open(message, 'Retry', { duration: 3000 })
      .onAction()
      .subscribe(() => this.load());
  }
}
