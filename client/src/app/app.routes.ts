import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { DevicesPageComponent } from './features/devices/devices-page.component';
import { LoginComponent } from './features/login/login.component';
import { UsersPageComponent } from './features/users/users-page.component';
import { ShellComponent } from './shell/shell.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  {
    // Every page inside the shell needs a valid session.
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: 'users', component: UsersPageComponent },
      { path: 'devices', component: DevicesPageComponent },
      { path: '', pathMatch: 'full', redirectTo: 'users' }, // Phase 4: dashboard
    ],
  },
  { path: '**', redirectTo: '' },
];
