import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { User } from '../models/user.model';

const TOKEN_KEY = 'iot.token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly currentUser = signal<User | null>(null);

  /** The logged-in account, or null. Components read it like a function: auth.user(). */
  readonly user = this.currentUser.asReadonly();
  /** Only decides what to *show*; the server still checks every write. */
  readonly isAdmin = computed(() => this.currentUser()?.role === 'admin');

  get token(): string | null {
    return sessionStorage.getItem(TOKEN_KEY); // cleared when the tab closes (architecture.md §8)
  }

  login(email: string, password: string): Observable<User> {
    return this.http
      .post<{ token: string; user: User }>(`${environment.apiUrl}/auth/login`, { email, password })
      .pipe(
        tap(({ token, user }) => {
          sessionStorage.setItem(TOKEN_KEY, token);
          this.currentUser.set(user);
        }),
        map(({ user }) => user),
      );
  }

  /** After a page reload: turns a saved token back into a user, or null if it no longer works. */
  restoreSession(): Observable<User | null> {
    if (this.currentUser()) return of(this.currentUser());
    if (!this.token) return of(null);
    return this.http.get<User>(`${environment.apiUrl}/auth/me`).pipe(
      tap((user) => this.currentUser.set(user)),
      catchError(() => {
        sessionStorage.removeItem(TOKEN_KEY);
        return of(null);
      }),
    );
  }

  logout(): void {
    sessionStorage.removeItem(TOKEN_KEY);
    this.currentUser.set(null);
    this.router.navigate(['/login']);
  }
}
