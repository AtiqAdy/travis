import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../../core/auth';
import { Alert } from '../../core/models';
import { apiResource } from '../../core/resource';
import { Notice, focusPageTitle } from '../../core/ui-state';
import { Icon } from '../../ui/icon';

@Component({
  selector: 'app-alerts',
  imports: [DatePipe, Icon],
  template: `
    <h1 tabindex="-1" class="text-3xl font-bold">Alerts</h1>
    <p class="mb-6 text-muted">
      Checked every minute: sensors that stop reporting, batteries below 20%, and heavy traffic lasting 10 minutes.
      Alerts close by themselves when the problem ends.
    </p>
    @if (alerts.error() || error(); as message) {
      <p role="alert" class="error mb-4">{{ message }}</p>
    }
    @if (alerts.data(); as data) {
      <section class="mb-8">
        <h2 class="mb-2 text-lg font-bold">Open ({{ data.open.length }})</h2>
        <ul class="space-y-3">
          @for (a of data.open; track a.id) {
            <li class="card flex flex-wrap items-center gap-4">
              <app-icon name="alert" [size]="24" class="text-danger" />
              <div class="min-w-0 flex-1 basis-60">
                <p class="font-semibold">{{ a.message }}</p>
                <p class="text-sm text-muted">
                  Since {{ a.opened_at | date: 'd MMM y, h:mm a' }}
                  @if (a.acknowledged_by) {
                    · Acknowledged by {{ a.acknowledged_by }}
                  }
                </p>
              </div>
              @if (!a.acknowledged_by) {
                <button type="button" class="btn btn-ghost" [attr.aria-disabled]="busy()" (click)="acknowledge(a)">
                  Acknowledge&ngsp;<span class="sr-only">{{ a.message }}</span>
                </button>
              }
            </li>
          } @empty {
            <li class="card flex items-center gap-3"><app-icon name="check" /> Nothing needs attention.</li>
          }
        </ul>
      </section>
      <section>
        <h2 class="mb-2 text-lg font-bold">Recently resolved</h2>
        @if (data.resolved.length) {
          <div class="table-wrap" role="region" aria-label="Resolved alerts table" tabindex="0">
            <table>
              <thead>
                <tr>
                  <th scope="col">Alert</th>
                  <th scope="col">Started</th>
                  <th scope="col">Resolved</th>
                </tr>
              </thead>
              <tbody>
                @for (a of data.resolved; track a.id) {
                  <tr>
                    <th scope="row">{{ a.message }}</th>
                    <td class="whitespace-nowrap">{{ a.opened_at | date: 'd MMM, h:mm a' }}</td>
                    <td class="whitespace-nowrap">{{ a.resolved_at | date: 'd MMM, h:mm a' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="text-muted">None yet.</p>
        }
      </section>
    }
  `,
})
export class AlertsPage {
  private readonly http = inject(HttpClient);
  private readonly notice = inject(Notice);
  protected readonly alerts = apiResource<{ open: Alert[]; resolved: Alert[] }>('/api/admin/alerts', 15000);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async acknowledge(alert: Alert) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(this.http.post(`/api/admin/alerts/${alert.id}/acknowledge`, {}));
      this.notice.message.set('Alert acknowledged.');
      focusPageTitle(); // the button is gone
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.busy.set(false);
      await this.alerts.refresh();
    }
  }
}
