import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  DEVICE_LIMITS,
  DEVICE_TYPES,
  Device,
  DeviceInput,
  DeviceType,
} from '../../models/device.model';
import { DeviceService } from './device.service';

/** Passed in when the dialog opens: a device to edit, or nothing to add a new one. */
export interface DeviceFormDialogData {
  device?: Device;
}

const { nameMin, nameMax, serialMin, serialMax, serialPattern, locationMax } = DEVICE_LIMITS;

@Component({
  selector: 'app-device-form-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ editDevice ? 'Edit device' : 'Add device' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" />
          <mat-error>{{ errorFor('name') }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Serial number</mat-label>
          <input matInput formControlName="serialNumber" class="serial" />
          <mat-hint>4-30 characters: letters, digits and -</mat-hint>
          <mat-error>{{ errorFor('serialNumber') }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Type</mat-label>
          <mat-select formControlName="type">
            @for (t of types; track t) {
              <mat-option [value]="t">{{ t }}</mat-option>
            }
          </mat-select>
          <mat-error>Required</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Location (optional)</mat-label>
          <input matInput formControlName="location" />
          <mat-error>{{ errorFor('location') }}</mat-error>
        </mat-form-field>
        @if (serverError()) {
          <p class="error" role="alert">{{ serverError() }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button color="primary" type="submit" [disabled]="saving()">Save</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    mat-form-field {
      width: 100%;
    }
    .serial {
      text-transform: uppercase; /* shows what the server will store */
    }
    .error {
      color: #dc2626;
      margin: 0;
    }
  `,
})
export class DeviceFormDialogComponent {
  private readonly data = inject<DeviceFormDialogData | null>(MAT_DIALOG_DATA, { optional: true });
  private readonly dialogRef = inject(MatDialogRef<DeviceFormDialogComponent, boolean>);
  private readonly deviceService = inject(DeviceService);

  readonly editDevice = this.data?.device;
  readonly types = DEVICE_TYPES;
  readonly serverError = signal('');
  readonly saving = signal(false);

  readonly form = inject(FormBuilder).nonNullable.group({
    name: [
      this.editDevice?.name ?? '',
      [Validators.required, Validators.minLength(nameMin), Validators.maxLength(nameMax)],
    ],
    serialNumber: [
      this.editDevice?.serialNumber ?? '',
      [
        Validators.required,
        Validators.minLength(serialMin),
        Validators.maxLength(serialMax),
        Validators.pattern(serialPattern),
      ],
    ],
    type: [(this.editDevice?.type ?? '') as DeviceType, Validators.required],
    location: [this.editDevice?.location ?? '', Validators.maxLength(locationMax)],
  });

  /** The message under a field. <mat-error> only shows once the field is touched and invalid. */
  errorFor(field: 'name' | 'serialNumber' | 'location'): string {
    const errors = this.form.controls[field].errors;
    if (!errors) return '';
    if (errors['server']) return errors['server']; // e.g. the 409 for a duplicate serial
    if (errors['required']) return 'Required';
    if (errors['pattern']) return 'Only letters, digits and -';
    if (errors['minlength']) return `At least ${errors['minlength'].requiredLength} characters`;
    if (errors['maxlength']) return `At most ${errors['maxlength'].requiredLength} characters`;
    return 'Invalid value';
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.serverError.set('');
    const input: DeviceInput = this.form.getRawValue();

    const id = this.editDevice?._id;
    const request = id ? this.deviceService.update(id, input) : this.deviceService.create(input);
    request.subscribe({
      next: () => this.dialogRef.close(true), // the Devices page reloads the list
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        if (err.status === 409) {
          // The serial number is the only unique device field, so show it under that field.
          const serial = this.form.controls.serialNumber;
          serial.setErrors({ server: 'That serial number is already in use' });
          serial.markAsTouched();
          return;
        }
        this.serverError.set(err.error?.message ?? 'Could not save');
      },
    });
  }
}
