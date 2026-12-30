import { HttpClient } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../core/auth';
import { focusPageTitle } from '../core/ui-state';
import { AuthCard } from '../ui/auth-card';

@Component({
  selector: 'app-verify',
  imports: [AuthCard, RouterLink],
  template: `
    <app-auth-card
      [heading]="done() ? 'Email verified' : 'Verify your email'"
      [subtitle]="
        done() ? 'An administrator will review your request.' : 'Confirm that this email address is yours.'
      "
    >
      @if (!done()) {
        @if (token()) {
          <button type="button" class="btn btn-primary w-full" [attr.aria-disabled]="busy()" (click)="verify()">
            {{ busy() ? 'Verifying…' : 'Verify my email' }}
          </button>
          @if (error()) {
            <p role="alert" class="error mt-4">{{ error() }}</p>
          }
        } @else {
          <p class="error">This link is incomplete. Open the full link from your verification email.</p>
        }
      }
      <a routerLink="/authorities/login" class="link mt-6 text-sm">Go to sign in</a>
    </app-auth-card>
  `,
})
export class VerifyPage {
  readonly token = input<string>(); // from ?token=
  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal('');
  private readonly http = inject(HttpClient);

  // A button, not automatic: email scanners that open links would otherwise use up the token
  async verify() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.http.post('/api/auth/verify', { token: this.token() }));
      this.done.set(true);
      setTimeout(focusPageTitle);
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
