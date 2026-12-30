import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Auth, errorText } from '../core/auth';
import { User } from '../core/models';
import { apiResource } from '../core/resource';
import { Notice, canSubmit } from '../core/ui-state';
import { Field } from '../ui/field';

@Component({
  selector: 'app-account',
  imports: [DatePipe, Field, FormsModule],
  template: `
    <h1 tabindex="-1" class="text-3xl font-bold">My account</h1>
    <p class="mb-6 text-muted">Your account and access details.</p>
    @if (me.error()) {
      <p role="alert" class="error mb-4">{{ me.error() }}</p>
    }
    <div class="max-w-xl space-y-4">
      @if (me.data(); as user) {
        <dl class="card grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
          <dt class="text-muted">Name</dt>
          <dd class="text-right font-medium">{{ user.full_name }}</dd>
          @if (user.organization) {
            <dt class="text-muted">Organization</dt>
            <dd class="text-right font-medium">{{ user.organization }}</dd>
          }
          <dt class="text-muted">Email</dt>
          <dd class="text-right font-medium break-all">{{ user.email }}</dd>
          <dt class="text-muted">Role</dt>
          <dd class="text-right font-medium">{{ user.role === 'role_admin' ? 'Administrator' : 'Authority' }}</dd>
          <dt class="text-muted">Last sign-in</dt>
          <dd class="text-right font-medium">{{ (user.last_sign_in | date: 'medium') ?? '—' }}</dd>
          <dt class="text-muted">Account created</dt>
          <dd class="text-right font-medium">{{ user.created_at | date: 'medium' }}</dd>
        </dl>
      }
      <section class="card">
        <h2 class="text-lg font-bold">Change password</h2>
        <p class="mb-4 text-sm text-muted">This signs you out on every other device.</p>
        <form #form="ngForm" class="space-y-4" (ngSubmit)="change(form, $event)">
          <app-field label="Current password">
            <input
              class="field" type="password" name="current" autocomplete="current-password" required
              [(ngModel)]="current"
            />
          </app-field>
          <app-field label="New password" hint="At least 8 characters">
            <input
              class="field" type="password" name="password" autocomplete="new-password" minlength="8" maxlength="72"
              required [(ngModel)]="password"
            />
          </app-field>
          @if (error()) {
            <p role="alert" class="error">{{ error() }}</p>
          }
          <button class="btn btn-primary" [attr.aria-disabled]="busy()">Change password</button>
        </form>
      </section>
    </div>
  `,
})
export class AccountPage {
  private readonly auth = inject(Auth);
  private readonly notice = inject(Notice);
  protected readonly me = apiResource<User>('/api/auth/me');
  protected readonly current = signal('');
  protected readonly password = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async change(form: NgForm, event: Event) {
    if (this.busy() || !canSubmit(form, event)) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.message.set('');
    try {
      await this.auth.changePassword(this.current(), this.password());
      form.resetForm();
      this.notice.message.set('Password changed.');
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
