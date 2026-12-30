import { Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, input, viewChild } from '@angular/core';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartOptions,
  LineController,
  LineElement,
  LinearScale,
  Plugin,
  PointElement,
  Tooltip,
} from 'chart.js';
import { colorVar, statusOf } from '../core/congestion';
import { Status, Thresholds } from '../core/models';
import { Theme } from '../core/theme';
import { StatusLabel } from './status';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
);

const cssColor = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * Congestion chart with a fixed 0-100% axis. A null value leaves a gap.
 * With thresholds, bars take their status colour and dashed lines mark where each status begins,
 * so status can be read from height as well as colour. The same numbers are in the table below it.
 */
@Component({
  selector: 'app-chart',
  imports: [StatusLabel],
  template: `
    @if (thresholds()) {
      <div class="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        @for (status of legend; track status) {
          <app-status [status]="status" />
        }
      </div>
    }
    <div class="relative h-72"><canvas #canvas role="img" [attr.aria-label]="summary()"></canvas></div>
    <details class="mt-3 text-sm">
      <summary class="inline-flex min-h-8 items-center rounded font-medium text-accent underline underline-offset-4">
        Show data table
      </summary>
      <div class="table-wrap mt-2 max-h-72" role="region" tabindex="0" [attr.aria-label]="label() + ' data table'">
        <table>
          <thead>
            <tr>
              <th scope="col">{{ axis() }}</th>
              <th scope="col">Congestion</th>
              @if (thresholds()) {
                <th scope="col">Status</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track $index) {
              <tr>
                <th scope="row">{{ row.label }}</th>
                <td>{{ row.value === null ? 'No data' : row.value + '%' }}</td>
                @if (thresholds()) {
                  <td><app-status [status]="row.status" /></td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </details>
  `,
})
export class CongestionChart {
  readonly type = input<'bar' | 'line'>('bar');
  readonly label = input.required<string>();
  /** What one label is, e.g. "Hour" or "Day" */
  readonly axis = input.required<string>();
  readonly labels = input.required<string[]>();
  readonly values = input.required<(number | null)[]>();
  readonly thresholds = input<Thresholds | null>(null);

  protected readonly legend: Status[] = ['Free Flow', 'Moderate', 'Heavy'];
  protected readonly rows = computed(() => {
    const thresholds = this.thresholds();
    return this.values().map((value, i) => ({
      label: this.labels()[i],
      value,
      status: value === null || !thresholds ? ('No data' as Status) : statusOf(value, thresholds),
    }));
  });
  protected readonly summary = computed(() => {
    const known = this.rows().filter((r) => r.value !== null);
    if (!known.length) return `${this.label()}: no data.`;
    const high = known.reduce((a, b) => (b.value! > a.value! ? b : a));
    const low = known.reduce((a, b) => (b.value! < a.value! ? b : a));
    return `${this.label()}. Highest ${high.value}% (${high.label}), lowest ${low.value}% (${low.label}). All values are in the data table that follows.`;
  });

  private readonly theme = inject(Theme);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart?: Chart;

  constructor() {
    afterRenderEffect(() => {
      this.theme.dark(); // colours below come from the active theme
      const line = this.type() === 'line';
      const last = this.values().length - 1;
      const data = {
        labels: this.labels(),
        datasets: [
          {
            data: this.values(),
            backgroundColor: line ? cssColor('--accent') : this.rows().map((r) => cssColor(colorVar(r.status))),
            borderColor: cssColor('--accent'),
            borderWidth: line ? 2 : 0,
            borderRadius: line ? 0 : { topLeft: 4, topRight: 4 },
            maxBarThickness: 24,
            pointRadius: this.values().map((_, i) => (i === last ? 5 : 0)),
            pointHoverRadius: 6,
            pointHitRadius: 24,
          },
        ],
      };
      // Updating in place animates from the old values to the new ones
      if (this.chart) {
        this.chart.data = data;
        this.chart.options = this.options();
        this.chart.update();
      } else {
        this.chart = new Chart(this.canvas().nativeElement, {
          type: this.type(),
          data,
          options: this.options(),
          plugins: [this.thresholdLines],
        });
      }
    });
    inject(DestroyRef).onDestroy(() => this.chart?.destroy());
  }

  private options(): ChartOptions {
    const muted = cssColor('--muted');
    return {
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 500 },
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        tooltip: {
          displayColors: false,
          callbacks: {
            label: ({ dataIndex }) => {
              const row = this.rows()[dataIndex];
              if (row.value === null) return 'No data';
              return this.thresholds() ? `${row.value}% · ${row.status}` : `${row.value}%`;
            },
          },
        },
      },
      scales: {
        x: { ticks: { color: muted, maxRotation: 0 }, grid: { display: false }, border: { color: muted } },
        y: {
          min: 0,
          max: 100,
          border: { display: false },
          ticks: { color: muted, stepSize: 25, callback: (v) => `${v}%` },
          grid: { color: cssColor('--line') },
        },
      },
    };
  }

  private readonly thresholdLines: Plugin = {
    id: 'thresholdLines',
    afterDatasetsDraw: ({ ctx, chartArea, scales }) => {
      const thresholds = this.thresholds();
      if (!thresholds) return;
      ctx.save();
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = cssColor('--muted');
      for (const [name, value] of [
        ['Moderate', thresholds.free_max],
        ['Heavy', thresholds.moderate_max],
      ] as const) {
        const y = scales['y'].getPixelForValue(value);
        const text = `${name} above ${value}%`;
        ctx.beginPath();
        ctx.moveTo(chartArea.left, y);
        ctx.lineTo(chartArea.right, y);
        ctx.stroke();
        ctx.fillStyle = cssColor('--surface');
        ctx.fillRect(chartArea.left + 2, y - 18, ctx.measureText(text).width + 8, 16);
        ctx.fillStyle = cssColor('--ink');
        ctx.fillText(text, chartArea.left + 6, y - 3);
      }
      ctx.restore();
    },
  };
}
