import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../core/auth';
import { AccessRequest, Alert } from '../core/models';
import { apiResource } from '../core/resource';
import { Header } from '../ui/header';
import { Icon } from '../ui/icon';

@Component({
  selector: 'app-staff-layout',
  imports: [Header, Icon, RouterLink, RouterLinkActive, RouterOutlet],
  host: { '(document:keydown.escape)': 'closeDrawer()' },
  template: `
    <app-header [subtitle]="admin ? 'Admin Console' : 'Authorities'" [live]="true">
      <button
        #toggle
        type="button"
        class="btn btn-brand w-11 px-0"
        aria-label="Menu"
        [attr.aria-expanded]="open()"
        (click)="open.set(!open())"
      >
        <app-icon name="menu" />
      </button>
    </app-header>
    <div class="flex">
      @if (open()) {
        <div class="fixed inset-0 top-20 z-20 bg-black/60 md:hidden" (click)="closeDrawer()"></div>
        <aside
          class="drawer on-brand fixed top-20 bottom-0 left-0 z-30 flex w-64 shrink-0 flex-col gap-6 overflow-y-auto border-t border-brand-soft p-3 md:sticky md:h-[calc(100vh-5rem)]"
        >
          <nav aria-label="Main" class="flex flex-col gap-1">
            @for (link of links; track link.to) {
              <a
                class="flex min-h-11 items-center justify-between rounded-lg border-l-4 border-transparent px-3 py-2 text-sm font-medium hover:bg-brand-soft"
                [routerLink]="link.to"
                routerLinkActive="border-white! bg-accent! font-bold text-accent-ink"
                ariaCurrentWhenActive="page"
                (click)="closeDrawer()"
              >
                {{ link.label }}
                @if (badges()[link.to]; as count) {
                  <span class="rounded-full bg-white px-2 text-xs leading-5 font-bold text-[#14344f]">
                    {{ count }}<span class="sr-only"> need attention</span>
                  </span>
                }
              </a>
            }
          </nav>
          <button type="button" class="btn btn-brand mt-auto" (click)="auth.logout()">Sign out</button>
        </aside>
      }
      <!-- While the phone menu covers the page, the page behind it cannot take focus -->
      <main id="main" tabindex="-1" class="min-w-0 flex-1 p-4 md:p-8" [inert]="phone() && open()">
        <router-outlet />
      </main>
    </div>
  `,
})
export class StaffLayout {
  protected readonly auth = inject(Auth);
  private readonly query = matchMedia('(width < 48rem)');
  protected readonly phone = signal(this.query.matches);
  protected readonly open = signal(!this.query.matches);
  private readonly toggle = viewChild.required<ElementRef<HTMLElement>>('toggle');
  protected readonly admin = this.auth.user()?.role === 'role_admin';
  protected readonly links = this.admin
    ? [
        { to: 'overview', label: 'Overview' },
        { to: 'alerts', label: 'Alerts' },
        { to: 'trends', label: 'Trend analysis' },
        { to: 'reports', label: 'Reports' },
        { to: 'notices', label: 'Road notices' },
        { to: 'sensors', label: 'Sensor nodes' },
        { to: 'locations', label: 'Locations' },
        { to: 'thresholds', label: 'Thresholds' },
        { to: 'approvals', label: 'Access approvals' },
        { to: 'activity', label: 'Activity log' },
        { to: 'account', label: 'My account' },
      ]
    : [
        { to: 'reports', label: 'Reports' },
        { to: 'notices', label: 'Road notices' },
        { to: 'account', label: 'My account' },
      ];
  private readonly users = this.admin ? apiResource<AccessRequest[]>('/api/admin/users', 15000) : null;
  private readonly alerts = this.admin ? apiResource<{ open: Alert[] }>('/api/admin/alerts', 15000) : null;
  protected readonly badges = computed<Record<string, number>>(() => ({
    approvals: (this.users?.data() ?? []).filter((u) => u.approval_status === 'pending').length,
    alerts: (this.alerts?.data()?.open ?? []).filter((a) => !a.acknowledged_by).length,
  }));

  constructor() {
    const onChange = () => {
      this.phone.set(this.query.matches);
      this.open.set(!this.query.matches);
    };
    this.query.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => this.query.removeEventListener('change', onChange));
  }

  protected closeDrawer() {
    if (!this.phone() || !this.open()) return;
    this.open.set(false);
    this.toggle().nativeElement.focus();
  }
}
