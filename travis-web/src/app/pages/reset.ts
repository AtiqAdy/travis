import { HttpClient } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../core/auth';
import { canSubmit, focusPageTitle } from '../core/ui-state';
import { AuthCard } from '../ui/auth-card';
import { Field } from '../ui/field';

@Component({
  selector: 'app-reset',
  imports: [AuthCard, Field, FormsModule, RouterLink],
  template: `
    <app-auth-card
      [heading]="done() ? 'Password changed' : 'Choose a new password'"
      [subtitle]="done() ? 'You can now sign in with your new password.' : ''"
    >
      @if (!done()) {
        @if (token()) {
          <form #form="ngForm" class="space-y-4" (ngSubmit)="submit(form, $event)">
            <app-field label="New password" hint="At least 8 characters">
              <input
                class="field" name="password" autocomplete="new-password" minlength="8" maxlength="72" required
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
              {{ busy() ? 'Saving…' : 'Save new password' }}
            </button>
          </form>
        } @else {
          <p class="error">This link is incomplete. Open the full link from your email.</p>
        }
      }
      <div class="mt-6 flex flex-wrap gap-x-6 text-sm">
        @if (!done()) {
          <a routerLink="/forgot-password" class="link">Request a new link</a>
        }
        <a routerLink="/authorities/login" class="link">Authorities sign in</a>
        <a routerLink="/admin/login" class="link">Admin sign in</a>
      </div>
    </app-auth-card>
  `,
})
export class ResetPage {
  readonly token = input<string>(); // from ?token=
  protected readonly password = signal('');
  protected readonly show = signal(false);
  protected readonly busy = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal('');
  private readonly http = inject(HttpClient);

  async submit(form: NgForm, event: Event) {
    if (this.busy() || !canSubmit(form, event)) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.http.post('/api/auth/reset', { token: this.token(), password: this.password() }));
      this.done.set(true);
      setTimeout(focusPageTitle);
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
