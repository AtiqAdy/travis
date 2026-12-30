import { DatePipe } from '@angular/common';
import { Component } from '@angular/core';
import { Activity } from '../../core/models';
import { apiResource } from '../../core/resource';

@Component({
  selector: 'app-activity',
  imports: [DatePipe],
  template: `
    <h1 tabindex="-1" class="text-3xl font-bold">Activity log</h1>
    <p class="mb-6 text-muted">The latest 200 changes made by administrators and authorities.</p>
    @if (activity.error()) {
      <p role="alert" class="error mb-4">{{ activity.error() }}</p>
    }
    <div class="table-wrap" role="region" aria-label="Activity log table" tabindex="0">
      <table>
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Change</th>
            <th scope="col">By</th>
          </tr>
        </thead>
        <tbody>
          @for (a of activity.data(); track a.id) {
            <tr>
              <td class="whitespace-nowrap">{{ a.at | date: 'd MMM y, h:mm a' }}</td>
              <th scope="row" class="min-w-56 break-words">{{ a.action }}</th>
              <td>{{ a.user_email }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="3" class="text-center text-muted">{{ activity.data() ? 'No changes yet.' : 'Loading…' }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class ActivityPage {
  protected readonly activity = apiResource<Activity[]>('/api/admin/activity', 30000);
}
