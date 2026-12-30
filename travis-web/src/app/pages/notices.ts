import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../core/auth';
import { NOTICE_TYPES, noticeLabel } from '../core/congestion';
import { NoticeType, PublicLive, StaffNotice } from '../core/models';
import { apiResource } from '../core/resource';
import { Notice, canSubmit, focusPageTitle } from '../core/ui-state';
import { Field } from '../ui/field';
import { Modal } from '../ui/modal';

const STATES = { active: 'Showing now', upcoming: 'Upcoming', ended: 'Ended' };

@Component({
  selector: 'app-notices',
  imports: [DatePipe, Field, FormsModule, Modal],
  template: `
    <div class="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 tabindex="-1" class="text-3xl font-bold">Road notices</h1>
        <p class="text-muted">Closures, accidents and events shown on the public traffic page.</p>
      </div>
      <button type="button" class="btn btn-primary" (click)="openForm()">Post notice</button>
    </div>
    @if (notices.error() || (!adding() && error()); as message) {
      <p role="alert" class="error mb-4">{{ message }}</p>
    }
    <div class="table-wrap" role="region" aria-label="Road notices table" tabindex="0">
      <table>
        <thead>
          <tr>
            <th scope="col">Notice</th>
            <th scope="col">Location</th>
            <th scope="col">Starts</th>
            <th scope="col">Ends</th>
            <th scope="col">State</th>
            <th scope="col">Posted by</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (n of notices.data(); track n.id) {
            <tr>
              <th scope="row" class="min-w-56">
                {{ noticeLabel(n.type) }}
                <span class="block font-normal break-words">{{ n.message }}</span>
              </th>
              <td>{{ n.location_name ?? 'All roads' }}</td>
              <td class="whitespace-nowrap">{{ n.starts_at | date: 'd MMM, h:mm a' }}</td>
              <td class="whitespace-nowrap">{{ n.ends_at ? (n.ends_at | date: 'd MMM, h:mm a') : 'Until ended' }}</td>
              <td class="whitespace-nowrap" [class.font-semibold]="n.state === 'active'">{{ states[n.state] }}</td>
              <td>{{ n.author ?? '—' }}</td>
              <td>
                @if (n.can_end) {
                  <button
                    type="button" class="btn btn-ghost btn-sm whitespace-nowrap" [attr.aria-disabled]="busy()"
                    (click)="end(n)"
                  >
                    {{ n.state === 'upcoming' ? 'Cancel' : 'End now' }}&ngsp;<span class="sr-only">{{ n.message }}</span>
                  </button>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="7" class="text-center text-muted">{{ notices.data() ? 'No notices yet.' : 'Loading…' }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    @if (adding()) {
      <app-modal heading="Post notice" (closed)="adding.set(false)">
        <form #form="ngForm" class="space-y-4" (ngSubmit)="post(form, $event)">
          <app-field label="Type">
            <select class="field" name="type" [(ngModel)]="type">
              @for (t of types; track t.value) {
                <option [value]="t.value">{{ t.label }}</option>
              }
            </select>
          </app-field>
          <app-field label="Location">
            <select class="field" name="location" [(ngModel)]="location">
              <option value="">All roads</option>
              @for (l of locations(); track l.code) {
                <option [value]="l.code">{{ l.name }}</option>
              }
            </select>
          </app-field>
          <app-field label="Message" hint="What is happening, and which way to go instead">
            <textarea class="field" name="message" rows="3" maxlength="300" required [(ngModel)]="message"></textarea>
          </app-field>
          <app-field label="Starts (optional)" hint="Leave empty to start now">
            <input class="field" type="datetime-local" name="starts" [(ngModel)]="starts" />
          </app-field>
          <app-field label="Ends (optional)" hint="Leave empty to end it yourself later">
            <input class="field" type="datetime-local" name="ends" [(ngModel)]="ends" />
          </app-field>
          @if (error()) {
            <p role="alert" class="error">{{ error() }}</p>
          }
          <div class="flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" class="btn btn-ghost" (click)="adding.set(false)">Cancel</button>
            <button class="btn btn-primary" [attr.aria-disabled]="busy()">Post notice</button>
          </div>
        </form>
      </app-modal>
    }
  `,
})
export class NoticesPage {
  private readonly http = inject(HttpClient);
  private readonly notice = inject(Notice);
  protected readonly notices = apiResource<StaffNotice[]>('/api/notices', 30000);
  private readonly live = apiResource<PublicLive>('/api/public/live');
  protected readonly locations = computed(() => this.live.data()?.locations ?? []);
  protected readonly types = NOTICE_TYPES;
  protected readonly noticeLabel = noticeLabel;
  protected readonly states = STATES;

  protected readonly adding = signal(false);
  protected readonly type = signal<NoticeType>('closure');
  protected readonly location = signal('');
  protected readonly message = signal('');
  protected readonly starts = signal('');
  protected readonly ends = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected openForm() {
    this.error.set('');
    this.type.set('closure');
    for (const field of [this.location, this.message, this.starts, this.ends]) field.set('');
    this.adding.set(true);
  }

  protected async post(form: NgForm, event: Event) {
    if (!canSubmit(form, event)) return;
    const time = (value: string) => (value ? new Date(value).getTime() : null); // the person's local time
    const body = {
      type: this.type(),
      location_code: this.location() || null,
      message: this.message(),
      starts_at: time(this.starts()),
      ends_at: time(this.ends()),
    };
    if (await this.run('Notice posted.', () => firstValueFrom(this.http.post('/api/notices', body)))) {
      this.adding.set(false);
    }
  }

  protected async end(n: StaffNotice) {
    const message = n.state === 'upcoming' ? 'Notice cancelled.' : 'Notice ended.';
    if (await this.run(message, () => firstValueFrom(this.http.post(`/api/notices/${n.id}/end`, {})))) {
      focusPageTitle(); // the button is gone
    }
  }

  private async run(message: string, action: () => Promise<unknown>) {
    if (this.busy()) return false;
    this.busy.set(true);
    this.error.set('');
    this.notice.message.set('');
    try {
      await action();
      await this.notices.refresh();
      this.notice.message.set(message);
      return true;
    } catch (err) {
      this.error.set(errorText(err));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
