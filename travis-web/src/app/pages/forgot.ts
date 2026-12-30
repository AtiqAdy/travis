import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../core/auth';
import { canSubmit, focusPageTitle } from '../core/ui-state';
import { AuthCard } from '../ui/auth-card';
import { Field } from '../ui/field';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-forgot',
  imports: [AuthCard, Field, FormsModule, RouterLink],
  template: `
    <app-auth-card
      [heading]="done() ? 'Check your inbox' : 'Forgot password'"
      [subtitle]="done() ? '' : 'Enter your email and we will send you a link to choose a new password.'"
    >
      @if (done()) {
        <p>
          If an account uses {{ email() }}, a reset link is on its way. It works for 1 hour. Check your spam folder too.
        </p>
      } @else {
        <form #form="ngForm" class="space-y-4" (ngSubmit)="submit(form, $event)">
          <app-field label="Email address">
            <input class="field" type="email" name="email" autocomplete="username" required email [(ngModel)]="email" />
          </app-field>
          @if (error()) {
            <p role="alert" class="error">{{ error() }}</p>
          }
          <button class="btn btn-primary w-full" [attr.aria-disabled]="busy()">
            {{ busy() ? 'Sending…' : 'Send reset link' }}
          </button>
        </form>
      }
      <div class="mt-6 flex flex-wrap gap-x-6 text-sm">
        <a routerLink="/authorities/login" class="link">Authorities sign in</a>
        <a routerLink="/admin/login" class="link">Admin sign in</a>
      </div>
    </app-auth-card>
  `,
})
export class ForgotPage {
  protected readonly email = signal('');
  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal('');
  private readonly http = inject(HttpClient);

  async submit(form: NgForm, event: Event) {
    if (this.busy() || !canSubmit(form, event)) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.http.post('/api/auth/forgot', { email: this.email() }));
      this.done.set(true);
      setTimeout(focusPageTitle);
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
