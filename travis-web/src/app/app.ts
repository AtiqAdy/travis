import { Component, Injector, afterNextRender, inject } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, skip } from 'rxjs';
import { Theme } from './core/theme';
import { Notice, focusPageTitle } from './core/ui-state';
import { Icon } from './ui/icon';

@Component({
  selector: 'app-root',
  imports: [Icon, RouterOutlet],
  template: `
    <a href="#main" class="skip-link" (click)="skipToMain($event)">Skip to main content</a>
    <router-outlet />
    <div role="status" class="fixed right-4 bottom-4 left-4 z-50 sm:left-auto">
      @if (notice.message(); as message) {
        <div class="toast on-brand flex items-center gap-3 rounded-xl border border-brand-muted py-2 pr-2 pl-4 shadow-xl">
          <app-icon name="check" />
          <span class="flex-1">{{ message }}</span>
          <button
            type="button"
            class="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-brand-soft"
            aria-label="Dismiss message"
            (click)="dismiss()"
          >
            <app-icon name="close" />
          </button>
        </div>
      }
    </div>
  `,
})
export class App {
  protected readonly notice = inject(Notice);

  constructor() {
    inject(Theme); // applies the light/dark choice on every page
    const injector = inject(Injector);
    // After moving to another page, start at its title. The first load is left to the browser.
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationEnd), skip(1))
      .subscribe(() => {
        this.notice.message.set('');
        afterNextRender({ read: focusPageTitle }, { injector });
      });
  }

  protected skipToMain(event: Event) {
    event.preventDefault(); // a plain #main link would leave the page because of <base href="/">
    document.getElementById('main')?.focus();
  }

  protected dismiss() {
    this.notice.message.set('');
    focusPageTitle();
  }
}
