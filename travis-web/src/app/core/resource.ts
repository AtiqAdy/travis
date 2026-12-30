import { HttpClient } from '@angular/common/http';
import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { errorText } from './auth';
import { LiveUpdates } from './ui-state';

export interface ApiResource<T> {
  data: Signal<T | null>;
  error: Signal<string>;
  refresh: () => Promise<void>;
}

/** Loads a URL now and, if refreshMs is given, again on that interval unless updates are paused. */
export function apiResource<T>(url: string, refreshMs = 0): ApiResource<T> {
  const http = inject(HttpClient);
  const live = inject(LiveUpdates);
  const data = signal<T | null>(null);
  const error = signal('');
  let latest = 0;

  const refresh = async () => {
    const request = ++latest;
    try {
      const value = await firstValueFrom(http.get<T>(url));
      if (request !== latest) return; // a newer request has started
      data.set(value);
      error.set('');
    } catch (err) {
      if (request === latest) error.set(errorText(err));
    }
  };

  void refresh();
  if (refreshMs) {
    const timer = setInterval(() => {
      if (!live.paused()) void refresh();
    }, refreshMs);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
  return { data, error, refresh };
}
