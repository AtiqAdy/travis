import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../../core/auth';
import { AccessRequest } from '../../core/models';
import { apiResource } from '../../core/resource';
import { Notice, focusPageTitle } from '../../core/ui-state';
import { Icon } from '../../ui/icon';

const SECTIONS = [
  { status: 'pending', title: 'Pending requests', dateLabel: 'Submitted' },
  { status: 'approved', title: 'Approved', dateLabel: 'Approved on' },
  { status: 'rejected', title: 'Rejected', dateLabel: 'Rejected on' },
] as const;

@Component({
  selector: 'app-approvals',
  imports: [DatePipe, Icon],
  template: `
    <h1 tabindex="-1" class="text-3xl font-bold">Access approvals</h1>
    <p class="mb-6 text-muted">
      Review town planner and local authority requests. Users must verify their email before approval.
    </p>
    @if (users.error() || error(); as message) {
      <p role="alert" class="error mb-4">{{ message }}</p>
    }
    @for (section of sections(); track section.status) {
      <section class="mb-8">
        <h2 class="mb-2 text-lg font-bold">{{ section.title }} ({{ section.rows.length }})</h2>
        @if (section.rows.length) {
          <div class="table-wrap" role="region" tabindex="0" [attr.aria-label]="section.title + ' table'">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Organization</th>
                  <th scope="col">Email status</th>
                  <th scope="col">{{ section.dateLabel }}</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (u of section.rows; track u.id) {
                  <tr>
                    <th scope="row">{{ u.full_name }}</th>
                    <td>{{ u.email }}</td>
                    <td>{{ u.organization ?? '—' }}</td>
                    <td>
                      <span class="flex items-center gap-1 whitespace-nowrap">
                        <app-icon [name]="u.email_verified ? 'check' : 'alert'" [size]="16" />
                        {{ u.email_verified ? 'Verified' : 'Not verified' }}
                      </span>
                    </td>
                    <td class="whitespace-nowrap">
                      {{ (section.status === 'pending' ? u.requested_at : u.reviewed_at) | date: 'd MMM y' }}
                    </td>
                    <td>
                      <div class="flex items-center gap-2">
                        @if (section.status !== 'approved' && u.email_verified) {
                          <button
                            type="button" class="btn btn-primary btn-sm" [attr.aria-disabled]="busy()"
                            (click)="decide(u, 'approved')"
                          >
                            Approve&ngsp;<span class="sr-only">{{ u.full_name }}</span>
                          </button>
                        }
                        @if (section.status !== 'rejected') {
                          <button
                            type="button" class="btn btn-ghost btn-sm" [attr.aria-disabled]="busy()"
                            (click)="decide(u, 'rejected')"
                          >
                            {{ section.status === 'approved' ? 'Revoke' : 'Reject'
                            }}&ngsp;<span class="sr-only">{{ u.full_name }}</span>
                          </button>
                        } @else if (!u.email_verified) {
                          <span class="text-muted">Waiting for email verification</span>
                        }
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <p class="text-muted">{{ users.data() ? 'None.' : 'Loading…' }}</p>
        }
      </section>
    }
  `,
})
export class ApprovalsPage {
  private readonly http = inject(HttpClient);
  private readonly notice = inject(Notice);
  protected readonly users = apiResource<AccessRequest[]>('/api/admin/users', 15000);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly sections = computed(() =>
    SECTIONS.map((section) => ({
      ...section,
      rows: (this.users.data() ?? []).filter((u) => u.approval_status === section.status),
    })),
  );

  protected async decide(user: AccessRequest, status: 'approved' | 'rejected') {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.message.set('');
    try {
      await firstValueFrom(this.http.put(`/api/admin/users/${user.id}/decision`, { status }));
      await this.users.refresh();
      this.notice.message.set(`${user.full_name} ${status}.`);
      focusPageTitle(); // the row has moved to another table
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
