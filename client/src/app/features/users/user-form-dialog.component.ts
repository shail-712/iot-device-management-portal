import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Role, User, USER_LIMITS, UserInput } from '../../models/user.model';
import { UserService } from './user.service';

/** Passed in when the dialog opens: a user to edit, or nothing to add a new one. */
export interface UserFormDialogData {
  user?: User;
}

const { nameMin, nameMax, emailMax, passwordMin, passwordMax } = USER_LIMITS;

@Component({
  selector: 'app-user-form-dialog',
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
    <h2 mat-dialog-title>{{ editUser ? 'Edit user' : 'Add user' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()">
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" />
          <mat-error>{{ errorFor('name') }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Email</mat-label>
          <input matInput type="email" formControlName="email" />
          <mat-error>{{ errorFor('email') }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Password</mat-label>
          <input matInput type="password" formControlName="password" autocomplete="new-password" />
          @if (editUser) {
            <mat-hint>Leave blank to keep the current password</mat-hint>
          }
          <mat-error>{{ errorFor('password') }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Role</mat-label>
          <mat-select formControlName="role">
            <mat-option value="user">user (read-only)</mat-option>
            <mat-option value="admin">admin</mat-option>
          </mat-select>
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
    .error {
      color: #dc2626;
      margin: 0;
    }
  `,
})
export class UserFormDialogComponent {
  private readonly data = inject<UserFormDialogData | null>(MAT_DIALOG_DATA, { optional: true });
  private readonly dialogRef = inject(MatDialogRef<UserFormDialogComponent, boolean>);
  private readonly userService = inject(UserService);

  readonly editUser = this.data?.user;
  readonly serverError = signal('');
  readonly saving = signal(false);

  readonly form = inject(FormBuilder).nonNullable.group({
    name: [
      this.editUser?.name ?? '',
      [Validators.required, Validators.minLength(nameMin), Validators.maxLength(nameMax)],
    ],
    email: [
      this.editUser?.email ?? '',
      [Validators.required, Validators.email, Validators.maxLength(emailMax)],
    ],
    // Required when adding; when editing, blank means "keep the current password".
    password: [
      '',
      this.editUser
        ? [Validators.minLength(passwordMin), Validators.maxLength(passwordMax)]
        : [
            Validators.required,
            Validators.minLength(passwordMin),
            Validators.maxLength(passwordMax),
          ],
    ],
    role: [(this.editUser?.role ?? 'user') as Role, Validators.required],
  });

  /** The message under a field. <mat-error> only shows once the field is touched and invalid. */
  errorFor(field: 'name' | 'email' | 'password'): string {
    const errors = this.form.controls[field].errors;
    if (!errors) return '';
    if (errors['required']) return 'Required';
    if (errors['email']) return 'Enter a valid email';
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
    const input: UserInput = this.form.getRawValue();
    if (!input.password) delete input.password; // edit with a blank password: keep the old one

    const id = this.editUser?._id;
    const request = id ? this.userService.update(id, input) : this.userService.create(input);
    request.subscribe({
      next: () => this.dialogRef.close(true), // the Users page reloads the list
      error: (err: HttpErrorResponse) => {
        // e.g. 409 "That email is already in use" or "You cannot demote the last admin"
        this.serverError.set(err.error?.message ?? 'Could not save');
        this.saving.set(false);
      },
    });
  }
}
