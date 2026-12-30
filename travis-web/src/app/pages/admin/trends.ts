import { formatDate } from '@angular/common';
import { Component, computed } from '@angular/core';
import { DEFAULT_THRESHOLDS, average, hourLabel, sameThresholds, statusOf } from '../../core/congestion';
import { AdminLive, Trends } from '../../core/models';
import { apiResource } from '../../core/resource';
import { CongestionChart } from '../../ui/chart';
import { StatusLabel } from '../../ui/status';

const dayLabel = (day: string, format: string) => formatDate(`${day}T00:00:00`, format, 'en-US');

@Component({
  selector: 'app-trends',
  imports: [CongestionChart, StatusLabel],
  template: `
    <h1 tabindex="-1" class="text-3xl font-bold">Trend analysis</h1>
    <p class="mb-6 text-muted">Average congestion across all locations, from stored readings.</p>
    @if (trends.error()) {
      <p role="alert" class="error mb-4">{{ trends.error() }}</p>
    }
    @if (trends.data(); as data) {
      @if (data.days.length === 0) {
        <p class="card text-muted">No readings yet. Charts appear once sensors start reporting.</p>
      } @else {
        <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <section class="card min-w-0 lg:col-span-2">
            <h2 class="mb-3 text-lg font-bold">Today by hour</h2>
            <app-chart
              label="Today's congestion by hour" axis="Hour" [labels]="hourLabels" [values]="hourly()"
              [thresholds]="thresholds()"
            />
          </section>
          <section class="card">
            <h2 class="mb-3 text-lg font-bold">Busiest hours today</h2>
            <ol class="divide-y divide-line">
              @for (p of peaks(); track p.hour) {
                <li class="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span class="text-lg font-semibold">{{ hourLabel(p.hour) }}</span>
                  <span class="flex items-center gap-3 text-sm">
                    <app-status [status]="statusFor(p.congestion)" />
                    <span class="font-semibold">{{ p.congestion }}%</span>
                  </span>
                </li>
              } @empty {
                <li class="text-muted">No readings today.</li>
              }
            </ol>
          </section>
        </div>
        <div class="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section class="card min-w-0">
            <h2 class="mb-3 text-lg font-bold">Last 7 days with readings</h2>
            <app-chart
              type="line" axis="Day" label="Congestion, last 7 days with readings" [labels]="week().labels"
              [values]="week().values"
            />
          </section>
          <section class="card min-w-0">
            <h2 class="mb-3 text-lg font-bold">Last 30 days</h2>
            <app-chart
              type="line" axis="Day" label="Congestion, last 30 days" [labels]="month().labels"
              [values]="month().values"
            />
          </section>
        </div>
        <section class="card mt-4">
          <h2 class="mb-3 text-lg font-bold">Summary</h2>
          <dl class="grid grid-cols-[1fr_auto] gap-x-6 gap-y-3 text-sm sm:max-w-xl">
            @for (row of summary(); track row[0]) {
              <dt class="text-muted">{{ row[0] }}</dt>
              <dd class="text-right font-semibold">{{ row[1] }}</dd>
            }
          </dl>
        </section>
      }
    }
  `,
})
export class TrendsPage {
  protected readonly trends = apiResource<Trends>('/api/admin/trends', 60000);
  private readonly live = apiResource<AdminLive>('/api/admin/live');
  protected readonly hourLabel = hourLabel;
  protected readonly hourLabels = Array.from({ length: 24 }, (_, h) => hourLabel(h));

  protected readonly thresholds = computed(() => this.live.data()?.thresholds ?? DEFAULT_THRESHOLDS, {
    equal: sameThresholds,
  });
  private readonly days = computed(() => this.trends.data()?.days ?? []);
  private readonly today = computed(() => this.trends.data()?.today ?? []);
  protected readonly hourly = computed(() =>
    this.hourLabels.map((_, h) => this.today().find((t) => t.hour === h)?.congestion ?? null),
  );
  protected readonly peaks = computed(() =>
    [...this.today()].sort((a, b) => b.congestion - a.congestion).slice(0, 3),
  );
  protected readonly week = computed(() => this.series(this.days().slice(-7), 'EEE'));
  protected readonly month = computed(() => this.series(this.days(), 'd MMM'));

  // Only shown when there is at least one day
  protected readonly summary = computed(() => {
    const days = this.days();
    const busiest = days.reduce((a, b) => (b.congestion > a.congestion ? b : a));
    return [
      ['Average congestion (last 7 days with readings)', `${average(days.slice(-7).map((d) => d.congestion))}%`],
      ['Average congestion (last 30 days)', `${average(days.map((d) => d.congestion))}%`],
      ['Busiest day (last 30 days)', `${dayLabel(busiest.day, 'EEE, d MMM')} (${busiest.congestion}%)`],
      ['Peak hour today', this.peaks().length ? hourLabel(this.peaks()[0].hour) : '—'],
    ];
  });

  protected statusFor(pct: number) {
    return statusOf(pct, this.thresholds());
  }

  private series(days: Trends['days'], format: string) {
    return { labels: days.map((d) => dayLabel(d.day, format)), values: days.map((d) => d.congestion) };
  }
}
