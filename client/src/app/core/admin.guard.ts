import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';

// For admin-only routes (none yet: the `user` role can see every page).
// Buttons are hidden with auth.isAdmin() instead. Neither replaces requireAdmin on the server.
export const adminGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(AuthService)
    .restoreSession()
    .pipe(map((user) => (user?.role === 'admin' ? true : router.createUrlTree(['/']))));
};
