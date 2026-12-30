import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, firstValueFrom, throwError } from 'rxjs';
import { Role, User } from './models';

export const homeOf = (role: Role) => (role === 'role_admin' ? '/admin/overview' : '/authorities/dashboard');

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  readonly user = signal<User | null>(null);
  // Kept in memory only, so refreshing or closing the page signs the user out (same as before).
  token: string | null = null;

  async login(email: string, password: string): Promise<User> {
    const res = await firstValueFrom(
      this.http.post<{ token: string; user: User }>('/api/auth/login', { email, password }),
    );
    this.token = res.token;
    this.user.set(res.user);
    return res.user;
  }

  /** Changing the password signs out every other device; this one continues with the new token. */
  async changePassword(current: string, password: string) {
    const res = await firstValueFrom(this.http.post<{ token: string }>('/api/auth/password', { current, password }));
    this.token = res.token;
  }

  logout() {
    const target = this.user()?.role === 'role_authority' ? '/authorities/login' : '/admin/login';
    this.token = null;
    this.user.set(null);
    return this.router.navigateByUrl(target);
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const token = auth.token;
  if (!token || !req.url.startsWith('/api/')) return next(req);
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })).pipe(
    catchError((err: HttpErrorResponse) => {
      // Session expired or access revoked
      if (err.status === 401 && auth.token === token) void auth.logout();
      return throwError(() => err);
    }),
  );
};

export function roleGuard(role: Role): CanActivateFn {
  return () => {
    const user = inject(Auth).user();
    const router = inject(Router);
    if (!user) return router.parseUrl(role === 'role_admin' ? '/admin/login' : '/authorities/login');
    return user.role === role || router.parseUrl('/unauthorized');
  };
}

export function errorText(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    return err.error?.error ?? 'Cannot reach the TRAVIS server. Please try again.';
  }
  return 'Something went wrong. Please try again.';
}
