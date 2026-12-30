import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth, errorText, homeOf } from '../core/auth';
import { canSubmit } from '../core/ui-state';
import { AuthCard } from '../ui/auth-card';
import { Field } from '../ui/field';

@Component({
  selector: 'app-login',
  imports: [AuthCard, Field, FormsModule, RouterLink],
  template: `
    <app-auth-card
      [heading]="isAdmin() ? 'Admin sign in' : 'Authorities sign in'"
      [subtitle]="isAdmin() ? 'For TRAVIS administrators.' : 'For town planners and local authorities.'"
    >
      <form #form="ngForm" class="space-y-4" (ngSubmit)="submit(form, $event)">
        <app-field label="Email address">
          <input class="field" type="email" name="email" autocomplete="username" required email [(ngModel)]="email" />
        </app-field>
        <app-field label="Password">
          <input
            class="field" name="password" autocomplete="current-password" required
            [type]="show() ? 'text' : 'password'" [(ngModel)]="password"
          />
        </app-field>
        <label class="flex min-h-8 items-center gap-2 text-sm">
          <input class="size-5 accent-accent" type="checkbox" name="show" [(ngModel)]="show" /> Show password
        </label>
        @if (error()) {
          <p role="alert" class="error">{{ error() }}</p>
        }
        <button class="btn btn-primary w-full" [attr.aria-disabled]="busy()">
          {{ busy() ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>
      <div class="mt-6 flex flex-wrap gap-x-6 text-sm">
        @if (!isAdmin()) {
          <a routerLink="/authorities/register" class="link">Request access</a>
        }
        <a routerLink="/forgot-password" class="link">Forgot password?</a>
        <a routerLink="/" class="link">Live traffic</a>
      </div>
    </app-auth-card>
  `,
})
export class LoginPage {
  readonly audience = input<'admin' | 'authority'>('admin'); // from the route's data
  protected readonly isAdmin = computed(() => this.audience() === 'admin');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly show = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  async submit(form: NgForm, event: Event) {
    if (this.busy() || !canSubmit(form, event)) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const user = await this.auth.login(this.email(), this.password());
      await this.router.navigateByUrl(homeOf(user.role));
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
