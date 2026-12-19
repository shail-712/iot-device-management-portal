import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { Device } from '../../models/device.model';
import { User } from '../../models/user.model';
import { UserService } from '../users/user.service';
import { DeviceService } from './device.service';

/** Passed in when the dialog opens: the device to assign. */
export interface AssignDialogData {
  device: Device;
}

@Component({
  selector: 'app-assign-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatSelectModule,
  ],
  template: `
    <h2 mat-dialog-title>Assign {{ data.device.name }}</h2>
    <mat-dialog-content>
      <mat-form-field appearance="outline">
        <mat-label>Assigned to</mat-label>
        <mat-select [formControl]="userId">
          <mat-option [value]="null">Unassigned</mat-option>
          @for (u of users(); track u._id) {
            <mat-option [value]="u._id">{{ u.name }} ({{ u.email }})</mat-option>
          }
        </mat-select>
      </mat-form-field>
      @if (serverError()) {
        <p class="error" role="alert">{{ serverError() }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Cancel</button>
      <button mat-flat-button color="primary" (click)="save()" [disabled]="saving()">Save</button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-form-field {
      width: 100%;
    }
    .error {
      color: #dc2626;
      margin: 0;
    }
  `,
})
export class AssignDialogComponent implements OnInit {
  readonly data = inject<AssignDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<AssignDialogComponent, boolean>);
  private readonly deviceService = inject(DeviceService);
  private readonly userService = inject(UserService);

  readonly users = signal<User[]>([]);
  readonly serverError = signal('');
  readonly saving = signal(false);
  // Starts on the current assignee, or "Unassigned" (null).
  readonly userId = new FormControl<string | null>(this.data.device.assignedTo?._id ?? null);

  ngOnInit(): void {
    this.userService.list().subscribe({
      next: (users) => this.users.set(users),
      error: (err: HttpErrorResponse) =>
        this.serverError.set(err.error?.message ?? 'Could not load users'),
    });
  }

  save(): void {
    this.saving.set(true);
    this.serverError.set('');
    this.deviceService.assign(this.data.device._id, this.userId.value).subscribe({
      next: () => this.dialogRef.close(true), // the Devices page reloads the list
      error: (err: HttpErrorResponse) => {
        // e.g. 404 "User not found" if that user was deleted a moment ago
        this.serverError.set(err.error?.message ?? 'Could not assign');
        this.saving.set(false);
      },
    });
  }
}
