import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../../core/auth';
import { DEFAULT_THRESHOLDS, colorOf } from '../../core/congestion';
import { AdminLive, Status } from '../../core/models';
import { apiResource } from '../../core/resource';
import { Notice, canSubmit } from '../../core/ui-state';
import { Field } from '../../ui/field';
import { StatusLabel } from '../../ui/status';

@Component({
  selector: 'app-thresholds',
  imports: [Field, FormsModule, StatusLabel],
  template: `
    <h1 tabindex="-1" class="text-3xl font-bold">Congestion thresholds</h1>
    <p class="mb-6 text-muted">The congestion levels that classify traffic as Free Flow, Moderate or Heavy.</p>
    @if (live.error()) {
      <p role="alert" class="error mb-4">{{ live.error() }}</p>
    }
    @if (live.data()) {
      <form #form="ngForm" class="card max-w-3xl space-y-6" (ngSubmit)="save(form, $event)">
        <div>
          <div class="flex h-4 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            @for (range of ranges(); track range.status) {
              <div [style.width.%]="range.width" [style.background-color]="color(range.status)"></div>
            }
          </div>
          <ul class="mt-3 flex flex-wrap gap-x-8 gap-y-2">
            @for (range of ranges(); track range.status) {
              <li class="flex items-center gap-2">
                <app-status [status]="range.status" /> {{ range.from }}% to {{ range.to }}%
              </li>
            }
          </ul>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <app-field
            label="Free Flow maximum" hint="Percent. Moderate starts just above this."
            formatHint="Use a whole number."
          >
            <input
              class="field" type="number" name="free" required pattern="[0-9]+" [min]="1" [max]="98"
              [(ngModel)]="freeMax"
            />
          </app-field>
          <app-field
            label="Moderate maximum" hint="Percent. Heavy starts just above this." formatHint="Use a whole number."
          >
            <input
              class="field" type="number" name="moderate" required pattern="[0-9]+" [min]="(freeMax() ?? 0) + 1"
              [max]="99" [(ngModel)]="moderateMax"
            />
          </app-field>
        </div>
        @if (error()) {
          <p role="alert" class="error">{{ error() }}</p>
        }
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-ghost" (click)="reset()">Reset to defaults</button>
          <button class="btn btn-primary" [attr.aria-disabled]="busy()">Save changes</button>
        </div>
      </form>
    }
  `,
})
export class ThresholdsPage {
  private readonly http = inject(HttpClient);
  private readonly notice = inject(Notice);
  protected readonly live = apiResource<AdminLive>('/api/admin/live');
  protected readonly color = colorOf;
  protected readonly freeMax = signal<number | null>(DEFAULT_THRESHOLDS.free_max);
  protected readonly moderateMax = signal<number | null>(DEFAULT_THRESHOLDS.moderate_max);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  // Preview of the three ranges; kept in order even while a number is being typed
  protected readonly ranges = computed(() => {
    const free = Math.min(Math.max(this.freeMax() ?? 0, 0), 98);
    const moderate = Math.min(Math.max(this.moderateMax() ?? 0, free + 1), 99);
    return [
      { status: 'Free Flow' as Status, from: 0, to: free, width: free },
      { status: 'Moderate' as Status, from: free + 1, to: moderate, width: moderate - free },
      { status: 'Heavy' as Status, from: moderate + 1, to: 100, width: 100 - moderate },
    ];
  });

  constructor() {
    effect(() => {
      const thresholds = this.live.data()?.thresholds;
      if (!thresholds) return;
      this.freeMax.set(thresholds.free_max);
      this.moderateMax.set(thresholds.moderate_max);
    });
  }

  protected reset() {
    this.freeMax.set(DEFAULT_THRESHOLDS.free_max);
    this.moderateMax.set(DEFAULT_THRESHOLDS.moderate_max);
  }

  protected async save(form: NgForm, event: Event) {
    if (this.busy() || !canSubmit(form, event)) return;
    this.busy.set(true);
    this.notice.message.set('');
    this.error.set('');
    try {
      const body = { free_max: this.freeMax(), moderate_max: this.moderateMax() };
      await firstValueFrom(this.http.put('/api/admin/thresholds', body));
      this.notice.message.set('Thresholds saved.');
    } catch (err) {
      this.error.set(errorText(err));
    } finally {
      this.busy.set(false);
    }
  }
}
