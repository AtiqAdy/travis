import { Component, computed, input } from '@angular/core';
import { colorOf } from '../core/congestion';
import { Status } from '../core/models';

/** Traffic status as a shape and a word, so it never depends on colour alone (WCAG 1.4.1). */
@Component({
  selector: 'app-status',
  host: { class: 'inline-flex items-center gap-2 font-semibold whitespace-nowrap' },
  template: `
    <svg width="14" height="14" viewBox="0 0 14 14" class="shrink-0 forced-color-adjust-none" aria-hidden="true">
      @switch (status()) {
        @case ('Free Flow') {
          <circle cx="7" cy="7" r="6" [style.fill]="color()" />
        }
        @case ('Moderate') {
          <path d="M7 1l6.5 12H.5z" [style.fill]="color()" />
        }
        @case ('Heavy') {
          <rect x="1" y="1" width="12" height="12" [style.fill]="color()" />
        }
        @default {
          <circle cx="7" cy="7" r="5" fill="none" stroke-width="2" [style.stroke]="color()" />
        }
      }
    </svg>
    {{ status() }}
  `,
})
export class StatusLabel {
  readonly status = input.required<Status>();
  protected readonly color = computed(() => colorOf(this.status()));
}
