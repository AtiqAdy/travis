import { Component, ElementRef, computed, contentChild, effect, input, signal } from '@angular/core';
import { NgModel, ValidationErrors } from '@angular/forms';
import { Icon } from './icon';

let nextId = 0;

function describe(label: string, errors: ValidationErrors, formatHint: string): string {
  if (errors['required']) return `${label} is required.`;
  if (errors['email']) return 'Enter an email address like name@example.com.';
  if (errors['minlength']) return `${label} must be at least ${errors['minlength'].requiredLength} characters.`;
  if (errors['min']) return `${label} must be ${errors['min'].min} or more.`;
  if (errors['max']) return `${label} must be ${errors['max'].max} or less.`;
  return formatHint || `${label} is not in the right format.`;
}

/** Wraps one ngModel control with its label, hint and error text, and connects them for screen readers. */
@Component({
  selector: 'app-field',
  imports: [Icon],
  host: { class: 'block' },
  template: `
    <label class="label" [attr.for]="id">{{ label() }}</label>
    @if (hint()) {
      <p class="text-sm text-muted" [id]="id + '-hint'">{{ hint() }}</p>
    }
    <ng-content />
    @if (message(); as text) {
      <p class="error" [id]="id + '-error'"><app-icon name="alert" [size]="18" /> {{ text }}</p>
    }
  `,
})
export class Field {
  readonly label = input.required<string>();
  readonly hint = input('');
  /** Error text for a value that does not match the control's pattern */
  readonly formatHint = input('');
  protected readonly id = `field-${nextId++}`;

  private readonly model = contentChild.required(NgModel);
  private readonly element = contentChild.required<NgModel, ElementRef<HTMLElement>>(NgModel, { read: ElementRef });
  private readonly changes = signal(0);

  protected readonly message = computed(() => {
    this.changes();
    const control = this.model().control;
    return control.touched && control.dirty && control.errors
      ? describe(this.label(), control.errors, this.formatHint())
      : '';
  });

  constructor() {
    effect((onCleanup) => {
      const events = this.model().control.events.subscribe(() => this.changes.update((n) => n + 1));
      onCleanup(() => events.unsubscribe());
    });
    effect(() => {
      const element = this.element().nativeElement;
      const invalid = this.message() !== '';
      const describedBy = [this.hint() && `${this.id}-hint`, invalid && `${this.id}-error`].filter(Boolean).join(' ');
      element.id = this.id;
      element.setAttribute('aria-invalid', String(invalid));
      if (describedBy) element.setAttribute('aria-describedby', describedBy);
      else element.removeAttribute('aria-describedby');
    });
  }
}
