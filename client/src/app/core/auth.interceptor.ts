import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

const LOGIN_URL = `${environment.apiUrl}/auth/login`;

// Adds "Authorization: Bearer <token>" to every call to our API, and to nothing else,
// so the token never leaks to another site.
// A 401 means the session is over (token expired, or the account was deleted): log out and
// go to /login (PRD §6). The login call itself is skipped: its 401 is "wrong password".
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token;
  if (!token || !req.url.startsWith(environment.apiUrl)) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && req.url !== LOGIN_URL) {
        auth.logout();
      }
      return throwError(() => err); // the page still gets the error, e.g. to stop a spinner
    }),
  );
};
