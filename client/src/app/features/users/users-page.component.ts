import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { AuthService } from '../../core/auth.service';
import { User } from '../../models/user.model';
import { UserFormDialogComponent, UserFormDialogData } from './user-form-dialog.component';
import { UserService } from './user.service';

const BASE_COLUMNS = ['name', 'email', 'role', 'createdAt'];

@Component({
  selector: 'app-users-page',
  standalone: true,
  imports: [DatePipe, MatButtonModule, MatIconModule, MatProgressBarModule, MatTableModule],
  template: `
    <div class="header">
      <h1>Users</h1>
      @if (auth.isAdmin()) {
        <button mat-flat-button color="primary" (click)="openDialog()">
          <mat-icon>add</mat-icon>Add user
        </button>
      }
    </div>

    <!-- No empty state: the list always holds at least the account that is logged in. -->
    <div class="progress">
      @if (loading()) {
        <mat-progress-bar mode="indeterminate" />
      }
    </div>
    <table mat-table [dataSource]="users()">
      <ng-container matColumnDef="name">
        <th mat-header-cell *matHeaderCellDef>Name</th>
        <td mat-cell *matCellDef="let u">{{ u.name }}</td>
      </ng-container>
      <ng-container matColumnDef="email">
        <th mat-header-cell *matHeaderCellDef>Email</th>
        <td mat-cell *matCellDef="let u">{{ u.email }}</td>
      </ng-container>
      <ng-container matColumnDef="role">
        <th mat-header-cell *matHeaderCellDef>Role</th>
        <td mat-cell *matCellDef="let u">{{ u.role }}</td>
      </ng-container>
      <ng-container matColumnDef="createdAt">
        <th mat-header-cell *matHeaderCellDef>Created</th>
        <td mat-cell *matCellDef="let u">{{ u.createdAt | date: 'dd MMM yyyy, HH:mm' }}</td>
      </ng-container>
      <ng-container matColumnDef="actions">
        <th mat-header-cell *matHeaderCellDef></th>
        <td mat-cell *matCellDef="let u" class="actions">
          <button mat-icon-button aria-label="Edit user" (click)="openDialog(u)">
            <mat-icon>edit</mat-icon>
          </button>
          <button mat-icon-button aria-label="Delete user" (click)="remove(u)">
            <mat-icon>delete</mat-icon>
          </button>
        </td>
      </ng-container>
      <tr mat-header-row *matHeaderRowDef="columns()"></tr>
      <tr mat-row *matRowDef="let row; columns: columns()"></tr>
    </table>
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
    table {
      border-radius: 8px;
      overflow: hidden;
    }
    .actions {
      text-align: right;
    }
    .progress {
      height: 4px; /* reserved, so the table doesn't jump when the bar appears */
    }
  `,
})
export class UsersPageComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly userService = inject(UserService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  readonly users = signal<User[]>([]);
  readonly loading = signal(false);
  // The `user` role gets no actions column at all, not just disabled buttons.
  readonly columns = computed(() =>
    this.auth.isAdmin() ? [...BASE_COLUMNS, 'actions'] : BASE_COLUMNS,
  );

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.userService.list().subscribe({
      next: (users) => {
        this.users.set(users);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.snackBar
          .open(err.error?.message ?? 'Could not load users', 'Retry', { duration: 3000 })
          .onAction()
          .subscribe(() => this.load());
      },
    });
  }

  openDialog(user?: User): void {
    this.dialog
      .open<UserFormDialogComponent, UserFormDialogData, boolean>(UserFormDialogComponent, {
        width: '480px',
        data: { user },
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.toast(user ? 'User updated' : 'User added');
          this.load();
        }
      });
  }

  remove(user: User): void {
    if (!confirm(`Delete ${user.name}?`)) return;
    this.userService.remove(user._id).subscribe({
      next: () => {
        this.toast('User deleted');
        this.load();
      },
      // 400 "own account" or 409 "last admin" come back from the server.
      error: (err: HttpErrorResponse) => this.toast(err.error?.message ?? 'Could not delete'),
    });
  }

  private toast(message: string): void {
    this.snackBar.open(message, 'Close', { duration: 3000 });
  }
}
