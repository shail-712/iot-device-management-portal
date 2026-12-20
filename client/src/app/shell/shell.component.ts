import { Component, DestroyRef, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { SocketService } from '../core/socket.service';

// The frame around every logged-in page: 240 px sidebar, 56 px top bar (architecture.md §10).
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatButtonModule, MatIconModule],
  template: `
    <aside class="sidebar">
      <div class="brand">IoT Portal</div>
      <nav>
        <a routerLink="/dashboard" routerLinkActive="active"
          ><mat-icon>dashboard</mat-icon>Dashboard</a
        >
        <a routerLink="/devices" routerLinkActive="active"><mat-icon>sensors</mat-icon>Devices</a>
        <a routerLink="/users" routerLinkActive="active"><mat-icon>group</mat-icon>Users</a>
      </nav>
    </aside>
    <header class="topbar">
      <span>{{ auth.user()?.name }} ({{ auth.user()?.role }})</span>
      <button mat-button (click)="auth.logout()"><mat-icon>logout</mat-icon>Log out</button>
    </header>
    <main class="content">
      @if (socket.connectionLost()) {
        <div class="banner" role="status">
          <mat-icon>sync</mat-icon>Reconnecting… Live updates are paused.
        </div>
      }
      <router-outlet />
    </main>
  `,
  styles: `
    :host {
      display: grid;
      grid-template: 56px 1fr / 240px 1fr;
      height: 100vh;
    }
    .sidebar {
      grid-row: 1 / 3;
      background: #022b3a;
      color: #fff;
    }
    .brand {
      height: 56px;
      display: flex;
      align-items: center;
      padding: 0 24px;
      font-weight: 600;
    }
    nav a {
      display: flex;
      align-items: center;
      gap: 12px;
      height: 48px;
      padding: 0 24px;
      color: #fff;
      text-decoration: none;
      opacity: 0.8;
    }
    nav a:hover {
      opacity: 1;
    }
    nav a.active {
      background: #1f7a8c;
      opacity: 1;
    }
    .topbar {
      background: #022b3a;
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 16px;
      padding: 0 24px;
    }
    .topbar button {
      color: #fff;
    }
    .content {
      padding: 24px;
      overflow: auto;
      background: #e1e5f2;
    }
    .banner {
      position: sticky;
      top: -24px; /* stays in view while the page scrolls (cancels the 24 px padding) */
      z-index: 2;
      display: flex;
      align-items: center;
      gap: 8px;
      margin: -24px -24px 16px;
      padding: 8px 24px;
      background: #fef3c7;
      color: #92400e;
      font-weight: 500;
    }
  `,
})
export class ShellComponent {
  readonly auth = inject(AuthService);
  readonly socket = inject(SocketService);

  constructor() {
    // The shell exists exactly while someone is logged in, so it owns the live connection:
    // opened here, closed when logout leaves the shell for /login.
    this.socket.connect();
    inject(DestroyRef).onDestroy(() => this.socket.disconnect());
  }
}
