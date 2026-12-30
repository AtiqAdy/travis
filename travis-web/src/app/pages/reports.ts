import { DecimalPipe, formatDate } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../core/auth';
import { hourLabel } from '../core/congestion';
import { Report } from '../core/models';
import { Notice, canSubmit } from '../core/ui-state';
import { CongestionChart } from '../ui/chart';
import { Field } from '../ui/field';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const DAY_MS = 24 * 3600 * 1000;
const isoDay = (ms: number) => formatDate(ms, 'yyyy-MM-dd', 'en-US');

@Component({
  selector: 'app-reports',
  imports: [CongestionChart, DecimalPipe, Field, FormsModule],
  template: `
    <h1 tabindex="-1" class="text-3xl font-bold">Reports</h1>
    <p class="mb-6 text-muted">Congestion over any period up to one year, for planning and road works.</p>

    <form #form="ngForm" class="card mb-6 flex flex-wrap items-end gap-4" (ngSubmit)="submit(form, $event)">
      <app-field label="From">
        <input class="field" type="date" name="from" required [max]="today" [(ngModel)]="from" />
      </app-field>
      <app-field label="To">
        <input class="field" type="date" name="to" required [max]="today" [(ngModel)]="to" />
      </app-field>
      <button class="btn btn-primary" [attr.aria-disabled]="busy()">{{ busy() ? 'Loading…' : 'Show report' }}</button>
      <button type="button" class="btn btn-ghost" [attr.aria-disabled]="busy()" (click)="download(form)">
        Download CSV
      </button>
    </form>
    @if (error()) {
      <p role="alert" class="error mb-4">{{ error() }}</p>
    }

    @if (report(); as r) {
      <h2 class="mb-3 text-lg font-bold">{{ period() }}</h2>
      @if (r.average === null) {
        <p class="card text-muted">No readings in this period.</p>
      } @else {
        <dl class="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div class="card">
            <dt class="text-sm text-muted">Average congestion</dt>
            <dd class="mt-1 text-3xl font-bold">{{ r.average }}%</dd>
          </div>
          <div class="card">
            <dt class="text-sm text-muted">Compared with the same number of days before</dt>
            <dd class="mt-1 text-xl font-bold">{{ change() }}</dd>
          </div>
          <div class="card">
            <dt class="text-sm text-muted">Sensor readings used</dt>
            <dd class="mt-1 text-3xl font-bold">{{ r.readings | number }}</dd>
          </div>
        </dl>

        <section class="mt-6">
          <h2 class="mb-3 text-lg font-bold">By location</h2>
          <div class="table-wrap" role="region" aria-label="Congestion by location" tabindex="0">
            <table>
              <thead>
                <tr>
                  <th scope="col">Location</th>
                  <th scope="col">Average</th>
                  <th scope="col">Busiest hour</th>
                  <th scope="col">Hours with heavy traffic</th>
                  <th scope="col">Readings</th>
                </tr>
              </thead>
              <tbody>
                @for (l of r.locations; track l.code) {
                  <tr>
                    <th scope="row">{{ l.name }}</th>
                    <td>{{ l.average }}%</td>
                    <td>{{ hourLabel(l.peak_hour) }} ({{ l.peak_congestion }}%)</td>
                    <td>{{ l.heavy_share }}%</td>
                    <td>{{ l.readings | number }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <section class="mt-6">
          <h2 class="text-lg font-bold">Busiest times of the week</h2>
          <p class="mb-3 text-sm text-muted">Average congestion (%) for each day and hour. Stronger blue means busier.</p>
          <div class="table-wrap" role="region" aria-label="Congestion by day and hour" tabindex="0">
            <table class="heatmap">
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  @for (h of hours; track h) {
                    <th scope="col">{{ hourLabel(h).slice(0, 2) }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of heatmap(); track row.day) {
                  <tr>
                    <th scope="row">{{ row.day }}</th>
                    @for (value of row.values; track $index) {
                      <td [style.background-color]="shade(value)">{{ value ?? '—' }}</td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>

        <section class="card mt-6 min-w-0">
          <h2 class="mb-3 text-lg font-bold">Day by day</h2>
          <app-chart
            type="line" axis="Day" label="Average congestion by day" [labels]="days().labels" [values]="days().values"
          />
        </section>
      }
    }
  `,
  styles: `
    .heatmap th,
    .heatmap td {
      padding: 0.5rem 0.4rem;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    .heatmap th:first-child {
      padding-left: 1rem;
      text-align: left;
    }
  `,
})
export class ReportsPage {
  private readonly http = inject(HttpClient);
  private readonly notice = inject(Notice);
  protected readonly hours = HOURS;
  protected readonly hourLabel = hourLabel;
  protected readonly today = isoDay(Date.now());
  protected readonly from = signal(isoDay(Date.now() - 29 * DAY_MS));
  protected readonly to = signal(this.today);
  protected readonly report = signal<Report | null>(null);
  protected readonly period = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected readonly change = computed(() => {
    const { average, previous_average: before } = this.report()!;
    if (average === null || before === null) return 'No earlier readings';
    const points = Math.abs(average - before);
    if (points === 0) return `No change (${before}%)`;
    return `${points} ${points === 1 ? 'point' : 'points'} ${average > before ? 'higher' : 'lower'} (was ${before}%)`;
  });
  protected readonly heatmap = computed(() => {
    const cells = new Map(this.report()!.week.map((w) => [w.weekday * 24 + w.hour, w.congestion]));
    return WEEKDAYS.map((day, d) => ({ day, values: HOURS.map((h) => cells.get(d * 24 + h) ?? null) }));
  });
  protected readonly days = computed(() => {
    const days = this.report()!.days;
    return {
      labels: days.map((d) => formatDate(`${d.day}T00:00:00`, 'd MMM', 'en-US')),
      values: days.map((d) => d.congestion),
    };
  });

  constructor() {
    void this.load();
  }

  // At most 45% accent, so the numbers on top keep at least 4.5:1 contrast in both themes
  protected shade(value: number | null) {
    return value === null ? '' : `color-mix(in srgb, var(--accent) ${value * 0.45}%, var(--surface))`;
  }

  protected submit(form: NgForm, event: Event) {
    if (canSubmit(form, event)) void this.load();
  }

  private async load() {
    await this.run(async (params) => {
      this.report.set(await firstValueFrom(this.http.get<Report>('/api/reports/summary', { params })));
      const day = (iso: string) => formatDate(`${iso}T00:00:00`, 'd MMM y', 'en-US');
      this.period.set(`${day(params.from)} to ${day(params.to)}`);
    });
  }

  protected async download(form: NgForm) {
    if (!form.valid) return;
    await this.run(async (params) => {
      const file = await firstValueFrom(this.http.get('/api/reports/export.csv', { params, responseType: 'blob' }));
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = `travis-${params.from}-to-${params.to}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      this.notice.message.set('CSV downloaded.');
    });
  }

  private async run(action: (params: { from: string; to: string }) => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await action({ from: this.from(), to: this.to() });
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
