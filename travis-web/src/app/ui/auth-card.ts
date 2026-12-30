import { Component, input } from '@angular/core';

/** Sign-in style page: navy brand panel beside (or, on phones, above) the form. */
@Component({
  selector: 'app-auth-card',
  template: `
    <div class="flex min-h-screen flex-col md:flex-row">
      <header class="on-brand flex flex-col justify-between gap-6 p-6 md:w-1/3 md:p-10">
        <div>
          <p class="text-2xl font-bold">TRAVIS</p>
          <p class="mt-1 text-brand-muted">Real-time traffic flow for UNIMAS roads</p>
        </div>
        <!-- What the three signs mean, as used on every page -->
        <ul class="hidden space-y-6 text-xl md:block">
          <li class="flex items-center gap-5">
            <svg width="44" height="44" viewBox="0 0 16 16" fill="none" stroke="#fff" aria-hidden="true"><circle cx="8" cy="8" r="6.5" /></svg>
            Free flow
          </li>
          <li class="flex items-center gap-5">
            <svg width="44" height="44" viewBox="0 0 16 16" fill="none" stroke="#fff" aria-hidden="true"><path d="M8 1.5L15 14H1z" stroke-linejoin="round" /></svg>
            Moderate traffic
          </li>
          <li class="flex items-center gap-5">
            <svg width="44" height="44" viewBox="0 0 16 16" fill="none" stroke="#fff" aria-hidden="true"><rect x="2" y="2" width="12" height="12" /></svg>
            Heavy traffic
          </li>
        </ul>
      </header>
      <main id="main" tabindex="-1" class="flex flex-1 items-center justify-center p-4">
        <div class="card w-full max-w-md p-6 sm:p-8">
          <h1 tabindex="-1" class="text-2xl font-bold">{{ heading() }}</h1>
          <p class="mt-1 mb-6 text-muted">{{ subtitle() }}</p>
          <ng-content />
        </div>
      </main>
    </div>
  `,
})
export class AuthCard {
  readonly heading = input.required<string>();
  readonly subtitle = input('');
}
