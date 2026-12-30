import { Injectable, signal } from '@angular/core';
import { NgForm } from '@angular/forms';

/** Lets people pause content that updates by itself (WCAG 2.2.2). */
@Injectable({ providedIn: 'root' })
export class LiveUpdates {
  readonly paused = signal(false);
}

/** Confirmation shown on screen and announced to screen readers. It stays until dismissed or the page changes. */
@Injectable({ providedIn: 'root' })
export class Notice {
  readonly message = signal('');
}

/** Moves focus to the page title, so keyboard and screen reader users are not left on a removed control. */
export function focusPageTitle() {
  document.querySelector<HTMLElement>('h1')?.focus();
}

/** True if the form can be sent. Otherwise shows every field error and moves focus to the first one. */
export function canSubmit(form: NgForm, event: Event): boolean {
  if (form.valid) return true;
  form.control.markAllAsTouched();
  form.control.markAllAsDirty(); // fields show their error once both touched and dirty
  (event.target as HTMLElement).querySelector<HTMLElement>('.ng-invalid')?.focus();
  return false;
}
