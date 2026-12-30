import { Component, input } from '@angular/core';

/** Visual only: the percentage and status are always written next to it. */
@Component({
  selector: 'app-congestion-bar',
  host: { class: 'block', 'aria-hidden': 'true' },
  template: `
    <div class="h-2.5 w-full overflow-hidden rounded-full border border-control">
      <div class="meter h-full" [style.transform]="'scaleX(' + pct() / 100 + ')'" [style.background-color]="color()"></div>
    </div>
  `,
})
export class CongestionBar {
  readonly pct = input.required<number>();
  readonly color = input.required<string>();
}
