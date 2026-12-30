import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { Theme } from '../core/theme';
import { LiveUpdates } from '../core/ui-state';
import { Icon } from './icon';
import { Signs } from './signs';

@Component({
  selector: 'app-header',
  imports: [DatePipe, Icon, Signs],
  host: { class: 'sticky top-0 z-40 block' },
  template: `
    <header class="on-brand flex min-h-20 items-center justify-between gap-3 px-4 shadow-md">
      <div class="flex min-w-0 items-center gap-3">
        <ng-content />
        <div class="min-w-0">
          <p class="flex items-center gap-3 text-2xl leading-tight font-bold">
            TRAVIS <app-signs class="hidden sm:inline-block" />
          </p>
          <p class="hidden text-sm text-brand-muted sm:block">{{ subtitle() }}</p>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <p class="hidden text-right md:block">
          <span class="block text-lg leading-tight font-semibold">{{ now() | date: 'h:mm a' }}</span>
          <span class="text-sm text-brand-muted">{{ now() | date: 'd MMM y' }}</span>
        </p>
        @if (live()) {
          <button type="button" class="btn btn-brand" (click)="updates.paused.set(!updates.paused())">
            <app-icon [name]="updates.paused() ? 'play' : 'pause'" [size]="18" />
            <span class="sr-only sm:not-sr-only">{{ updates.paused() ? 'Resume' : 'Pause' }}</span>
            <span class="sr-only">live updates</span>
          </button>
        }
        <button
          type="button"
          class="btn btn-brand w-11 px-0"
          [attr.aria-label]="theme.dark() ? 'Switch to light mode' : 'Switch to dark mode'"
          (click)="theme.toggle()"
        >
          <app-icon [name]="theme.dark() ? 'sun' : 'moon'" />
        </button>
      </div>
    </header>
  `,
})
export class Header {
  readonly subtitle = input.required<string>();
  /** Shows the pause button on pages whose data refreshes by itself */
  readonly live = input(false);
  protected readonly theme = inject(Theme);
  protected readonly updates = inject(LiveUpdates);
  protected readonly now = signal(new Date());

  constructor() {
    const timer = setInterval(() => {
      if (!this.updates.paused()) this.now.set(new Date());
    }, 10000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}
