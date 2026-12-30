import { DatePipe } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DEFAULT_THRESHOLDS, average, hourLabel, noticeLabel, sameThresholds, statusOf, travelAdvice } from '../core/congestion';
import { Outlook, Pattern, PublicLive, RoadNotice, Status } from '../core/models';
import { apiResource } from '../core/resource';
import { CongestionChart } from '../ui/chart';
import { Header } from '../ui/header';
import { Icon } from '../ui/icon';
import { TrafficMap } from '../ui/map';
import { StatusLabel } from '../ui/status';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

@Component({
  selector: 'app-commuter',
  imports: [CongestionChart, DatePipe, FormsModule, Header, Icon, RouterLink, StatusLabel, TrafficMap],
  template: `
    <app-header subtitle="Real-time traffic flow and patterns" [live]="true" />
    <main id="main" tabindex="-1">
      <section class="on-brand border-t border-brand-soft px-4 py-8">
        <h1 tabindex="-1" class="text-3xl font-bold sm:text-4xl">{{ headline() }}</h1>
        <dl class="mt-8 grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4">
          @for (figure of figures(); track figure.title) {
            <div>
              <dt class="text-sm text-brand-muted">{{ figure.title }}</dt>
              <dd class="text-2xl font-bold">{{ figure.value }}</dd>
            </div>
          }
        </dl>
      </section>

      <div class="space-y-4 p-4">
        @if (live.error() || patterns.error(); as message) {
          <p role="alert" class="error">{{ message }}</p>
        }

        @if (notices.data(); as list) {
          @if (list.length) {
            <section aria-labelledby="notices-title">
              <h2 id="notices-title" class="mb-2 text-lg font-bold">Road notices</h2>
              <ul class="space-y-2">
                @for (n of list; track n.id) {
                  <li class="card flex items-start gap-3">
                    <app-icon name="alert" class="mt-0.5 text-accent" />
                    <div class="min-w-0">
                      <p class="font-bold">
                        {{ noticeLabel(n.type) }}{{ n.location_name ? ': ' + n.location_name : '' }}
                      </p>
                      <p class="break-words">{{ n.message }}</p>
                      <p class="text-sm text-muted">
                        Since {{ n.starts_at | date: 'd MMM, h:mm a' }}
                        @if (n.ends_at) {
                          until {{ n.ends_at | date: 'd MMM, h:mm a' }}
                        }
                      </p>
                    </div>
                  </li>
                }
              </ul>
            </section>
          }
        }

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <app-map #map class="lg:col-span-2" [locations]="locations()" />
          <section class="card" aria-labelledby="roads-title">
            <h2 id="roads-title" class="text-lg font-bold">Roads now</h2>
            <ul class="divide-y divide-line">
              @for (l of locations(); track l.code) {
                <li class="py-4 last:pb-0">
                  <div class="flex items-start justify-between gap-4">
                    <div class="min-w-0">
                      <h3 class="font-semibold">{{ l.name }}</h3>
                      <app-status class="mt-1 text-sm" [status]="l.status" />
                    </div>
                    <p class="text-3xl font-bold tabular-nums">{{ l.hasData ? l.pct + '%' : '—' }}</p>
                  </div>
                  <p class="mt-1 text-sm text-muted">{{ l.hasData ? l.vehicles + ' vehicles' : 'No recent reading' }}</p>
                  @for (line of advice()[l.code]; track line) {
                    <p class="mt-1 text-sm">{{ line }}</p>
                  }
                  <button type="button" class="link mt-1 text-sm" (click)="map.show(l.code)">
                    Show on map<span class="sr-only">: {{ l.name }}</span>
                  </button>
                </li>
              } @empty {
                @if (live.data()) {
                  <li class="py-4 text-muted">No monitored locations yet.</li>
                }
              }
            </ul>
          </section>
        </div>

        @if (outlookRows().length) {
          <section>
            <h2 class="text-lg font-bold">Plan your trip</h2>
            <p class="mb-3 text-sm text-muted">
              Usual congestion for the next hours, from the last 30 days. This is not a forecast of today's events.
            </p>
            <div class="table-wrap" role="region" aria-label="Usual congestion for the next hours" tabindex="0">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Location</th>
                    @for (h of outlookRows()[0].hours; track h.hour) {
                      <th scope="col">{{ $first ? 'Now' : hourLabel(h.hour) }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (row of outlookRows(); track row.name) {
                    <tr>
                      <th scope="row">{{ row.name }}</th>
                      @for (h of row.hours; track h.hour) {
                        <td>
                          <span class="block font-bold">{{ h.congestion === null ? '—' : h.congestion + '%' }}</span>
                          <app-status class="text-xs font-normal" [status]="h.status" />
                        </td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </section>
        }

        <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <section class="card min-w-0 lg:col-span-2">
            <div class="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 class="text-lg font-bold">{{ chartTitle() }}</h2>
                <p class="text-sm text-muted">Average congestion by hour, last 30 days</p>
              </div>
              <label class="label max-w-full">
                Location
                <select class="field" [(ngModel)]="selected">
                  <option value="">All locations</option>
                  @for (l of locations(); track l.code) {
                    <option [value]="l.code">{{ l.name }}</option>
                  }
                </select>
              </label>
            </div>
            @if (hasPattern()) {
              <app-chart
                axis="Hour" [label]="chartTitle()" [labels]="hourLabels" [values]="hourly()"
                [thresholds]="thresholds()"
              />
            } @else {
              <p class="py-24 text-center text-muted">No traffic history yet.</p>
            }
          </section>

          <section class="card">
            <h2 class="mb-4 text-lg font-bold">Locations by status</h2>
            <ul class="divide-y divide-line">
              @for (row of statusCounts(); track row.status) {
                <li class="flex items-center justify-between py-3">
                  <app-status [status]="row.status" />
                  <span class="text-2xl font-bold">{{ row.count }}</span>
                </li>
              }
            </ul>
          </section>
        </div>
      </div>
    </main>
    <footer class="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-4 py-6 text-sm text-muted">
      <span>Traffic Data Visualization · by aaida</span>
      <a routerLink="/authorities/login" class="link">Authorities</a>
      <a routerLink="/admin/login" class="link">Admin</a>
    </footer>
  `,
})
export class CommuterPage {
  protected readonly live = apiResource<PublicLive>('/api/public/live', 5000);
  protected readonly patterns = apiResource<Pattern[]>('/api/public/patterns', 300000);
  protected readonly notices = apiResource<RoadNotice[]>('/api/public/notices', 30000);
  private readonly outlook = apiResource<Outlook[]>('/api/public/outlook', 300000);
  protected readonly selected = signal('');
  protected readonly noticeLabel = noticeLabel;
  protected readonly hourLabel = hourLabel;
  protected readonly hourLabels = HOURS.map(hourLabel);

  protected readonly locations = computed(() => this.live.data()?.locations ?? []);
  // Compared by value, so the chart only redraws when the limits really change
  protected readonly thresholds = computed(() => this.live.data()?.thresholds ?? DEFAULT_THRESHOLDS, {
    equal: sameThresholds,
  });
  private readonly reporting = computed(() => this.locations().filter((l) => l.hasData));

  private readonly hoursOf = computed(
    () => new Map((this.outlook.data() ?? []).map((o) => [o.location_code, o.hours])),
  );
  protected readonly advice = computed<Record<string, string[] | null>>(() =>
    Object.fromEntries(
      this.locations().map((l) => {
        const lines = travelAdvice(l.hasData ? l.pct : null, this.hoursOf().get(l.code) ?? [], this.thresholds().free_max);
        return [l.code, lines.length ? lines : null];
      }),
    ),
  );
  protected readonly outlookRows = computed(() =>
    this.locations()
      .filter((l) => this.hoursOf().has(l.code))
      .map((l) => ({
        name: l.name,
        hours: this.hoursOf()
          .get(l.code)!
          .map((h) => ({
            ...h,
            status: h.congestion === null ? ('No data' as Status) : statusOf(h.congestion, this.thresholds()),
          })),
      })),
  );

  private hourlyFor(code: string) {
    const rows = (this.patterns.data() ?? []).filter((p) => !code || p.location_code === code);
    return HOURS.map((hour) => average(rows.filter((p) => p.hour === hour).map((p) => p.congestion)));
  }

  protected readonly hourly = computed(() => this.hourlyFor(this.selected()));
  protected readonly hasPattern = computed(() => this.hourly().some((v) => v !== null));
  protected readonly chartTitle = computed(() => {
    const location = this.locations().find((l) => l.code === this.selected());
    return `Traffic pattern: ${location?.name ?? 'all locations'}`;
  });

  protected readonly statusCounts = computed(() =>
    (['Free Flow', 'Moderate', 'Heavy', 'No data'] as Status[])
      .map((status) => ({ status, count: this.locations().filter((l) => l.status === status).length }))
      .filter((row) => row.status !== 'No data' || row.count > 0),
  );

  /** The page title says what is happening, not just what the page is. */
  protected readonly headline = computed(() => {
    const roads = [...this.reporting()].sort((a, b) => b.pct - a.pct);
    const [busiest] = roads;
    if (!busiest) return this.live.data() ? 'No live readings from UNIMAS roads' : 'Traffic on UNIMAS roads';
    if (busiest.status === 'Free Flow') return 'UNIMAS roads are flowing freely';
    return `${busiest.name} has ${busiest.status.toLowerCase()} traffic`;
  });

  protected readonly figures = computed(() => {
    const overall = this.hourlyFor('').map((v) => v ?? -1);
    const peak = Math.max(...overall);
    const pcts = this.reporting().map((l) => l.pct);
    const percent = (v: number | null) => (v === null ? '—' : `${v}%`);
    return [
      { title: 'Busiest hour', value: peak < 0 ? '—' : hourLabel(overall.indexOf(peak)) },
      { title: 'Highest congestion now', value: percent(pcts.length ? Math.max(...pcts) : null) },
      { title: 'Average congestion now', value: percent(average(pcts)) },
      { title: 'Locations with heavy traffic', value: String(this.reporting().filter((l) => l.status === 'Heavy').length) },
    ];
  });
}
