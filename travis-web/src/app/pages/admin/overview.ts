import { Component, computed } from '@angular/core';
import { colorOf } from '../../core/congestion';
import { AdminLive } from '../../core/models';
import { apiResource } from '../../core/resource';
import { CongestionBar } from '../../ui/congestion-bar';
import { Icon } from '../../ui/icon';
import { StatusLabel } from '../../ui/status';

@Component({
  selector: 'app-overview',
  imports: [CongestionBar, Icon, StatusLabel],
  template: `
    <h1 tabindex="-1" class="text-3xl font-bold">Overview</h1>
    <p class="mb-6 text-muted">System health and live congestion.</p>
    @if (live.error()) {
      <p role="alert" class="error mb-4">{{ live.error() }}</p>
    }
    <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      @for (stat of stats(); track stat.label) {
        <div class="card">
          <dt class="text-sm text-muted">{{ stat.label }}</dt>
          <dd class="mt-2 flex items-center gap-2 text-3xl font-bold" [class.text-danger]="stat.danger">
            {{ stat.value }}
            @if (stat.danger) {
              <app-icon name="alert" [size]="24" /><span class="sr-only">Needs attention</span>
            }
          </dd>
        </div>
      }
    </dl>
    <section class="card mt-6">
      <h2 class="mb-4 text-lg font-bold">Live location status</h2>
      <ul class="space-y-5">
        @for (l of live.data()?.locations; track l.code) {
          <li class="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 md:grid-cols-[2fr_6rem_3fr_11rem]">
            <span class="font-semibold">{{ l.name }}</span>
            <span class="text-sm text-muted">{{ l.hasData ? l.vehicles + ' vehicles' : 'No reading' }}</span>
            <app-congestion-bar class="col-span-2 md:col-span-1" [pct]="l.pct" [color]="color(l.status)" />
            <span class="col-span-2 flex items-center justify-between gap-3 text-sm md:col-span-1">
              <app-status [status]="l.status" />
              @if (l.hasData) {
                <span class="font-semibold">{{ l.pct }}%</span>
              }
            </span>
          </li>
        } @empty {
          <li class="text-muted">{{ live.data() ? 'No locations registered yet.' : 'Loading…' }}</li>
        }
      </ul>
    </section>
  `,
})
export class OverviewPage {
  protected readonly live = apiResource<AdminLive>('/api/admin/live', 5000);
  protected readonly color = colorOf;
  protected readonly stats = computed(() => {
    const data = this.live.data();
    if (!data) return [];
    const monitored = data.sensors.filter((s) => s.reports);
    const online = monitored.filter((s) => s.online).length;
    const offline = monitored.length - online;
    const critical = data.locations.filter((l) => l.status === 'Heavy').length;
    return [
      { label: 'Sensor nodes online', value: `${online}/${monitored.length}`, danger: false },
      { label: 'Offline sensors', value: offline, danger: offline > 0 },
      { label: 'Monitored locations', value: data.locations.length, danger: false },
      { label: 'Locations with heavy traffic', value: critical, danger: critical > 0 },
    ];
  });
}
