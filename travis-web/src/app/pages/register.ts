import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../core/auth';
import { canSubmit, focusPageTitle } from '../core/ui-state';
import { AuthCard } from '../ui/auth-card';
import { Field } from '../ui/field';

@Component({
  selector: 'app-register',
  imports: [AuthCard, Field, FormsModule, RouterLink],
  template: `
    <app-auth-card
      [heading]="done() ? 'Request received' : 'Request access'"
      [subtitle]="done() ? '' : 'For town planners and local authorities. All fields are required.'"
    >
      @if (done(); as result) {
        <p>
          @if (result.emailSent) {
            Check your inbox (and spam folder) for a verification link. After that, an administrator reviews your
            request.
          } @else {
            Your request is saved, but the verification email could not be sent. Please contact the administrator.
          }
        </p>
      } @else {
        <form #form="ngForm" class="space-y-4" (ngSubmit)="submit(form, $event)">
          <app-field label="Full name">
            <input class="field" name="fullName" autocomplete="name" maxlength="120" required [(ngModel)]="fullName" />
          </app-field>
          <app-field label="Organization">
            <input
              class="field" name="organization" autocomplete="organization" maxlength="160" required
              [(ngModel)]="organization"
            />
          </app-field>
          <app-field label="Email address">
            <input class="field" type="email" name="email" autocomplete="email" required email [(ngModel)]="email" />
          </app-field>
          <app-field label="Password" hint="At least 8 characters">
            <input
              class="field" type="password" name="password" autocomplete="new-password" minlength="8" maxlength="72"
              required [(ngModel)]="password"
            />
          </app-field>
          @if (error()) {
            <p role="alert" class="error">{{ error() }}</p>
          }
          <button class="btn btn-primary w-full" [attr.aria-disabled]="busy()">
            {{ busy() ? 'Sending…' : 'Send request' }}
          </button>
        </form>
      }
      <a routerLink="/authorities/login" class="link mt-6 text-sm">Back to sign in</a>
    </app-auth-card>
  `,
})
export class RegisterPage {
  protected readonly fullName = signal('');
  protected readonly organization = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly done = signal<{ emailSent: boolean } | null>(null);
  private readonly http = inject(HttpClient);

  async submit(form: NgForm, event: Event) {
    if (this.busy() || !canSubmit(form, event)) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const body = {
        fullName: this.fullName(),
        organization: this.organization(),
        email: this.email(),
        password: this.password(),
      };
      this.done.set(await firstValueFrom(this.http.post<{ emailSent: boolean }>('/api/auth/register', body)));
      setTimeout(focusPageTitle); // the form is gone, so continue from the new title
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
