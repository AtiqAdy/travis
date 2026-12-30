import { Component, computed, input } from '@angular/core';

const PATHS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6L6 18',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 119.5 4a6.5 6.5 0 0010.5 10.5z',
  pause: 'M9 5v14M15 5v14',
  play: 'M7 5l12 7-12 7z',
  alert: 'M12 3l10 18H2zM12 10v5M12 18v.01',
  check: 'M5 13l4 4L19 7',
};

/** Decorative icon. The control it sits in must have its own text or aria-label. */
@Component({
  selector: 'app-icon',
  host: { class: 'inline-block shrink-0' },
  template: `
    <svg
      [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
    >
      <path [attr.d]="path()" />
    </svg>
  `,
})
export class Icon {
  readonly name = input.required<keyof typeof PATHS>();
  readonly size = input(20);
  protected readonly path = computed(() => PATHS[this.name()]);
}
