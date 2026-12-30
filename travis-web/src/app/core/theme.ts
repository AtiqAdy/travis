import { Injectable, effect, signal } from '@angular/core';

const KEY = 'travis-theme';

@Injectable({ providedIn: 'root' })
export class Theme {
  readonly dark = signal(this.initial());

  constructor() {
    effect(() => document.documentElement.classList.toggle('dark', this.dark()));
  }

  toggle() {
    this.dark.update((d) => !d);
    try {
      localStorage.setItem(KEY, this.dark() ? 'dark' : 'light');
    } catch {
      // storage blocked: the choice just is not remembered
    }
  }

  // The saved choice, or else the device's own light/dark setting
  private initial() {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) return saved === 'dark';
    } catch {
      // fall through to the device setting
    }
    return matchMedia('(prefers-color-scheme: dark)').matches;
  }
}
