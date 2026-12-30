import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule, NgForm } from '@angular/forms';
import { expect, it } from 'vitest';
import { canSubmit } from '../core/ui-state';
import { Field } from './field';

@Component({
  imports: [Field, FormsModule],
  template: `
    <form #form="ngForm" (ngSubmit)="submit(form, $event)">
      <app-field label="Password" hint="At least 8 characters">
        <input name="password" required [(ngModel)]="password" />
      </app-field>
      <button>Send</button>
    </form>
  `,
})
class Host {
  password = '';
  sent = false;
  submit(form: NgForm, event: Event) {
    this.sent = canSubmit(form, event);
  }
}

it('connects label, hint and error to the control, and focuses the first error on submit', async () => {
  const fixture = TestBed.createComponent(Host);
  const page = fixture.nativeElement as HTMLElement;
  document.body.append(page);
  await fixture.whenStable();
  const input = page.querySelector('input')!;
  const description = () =>
    (input.getAttribute('aria-describedby') ?? '').split(' ').map((id) => page.querySelector(`#${id}`)?.textContent?.trim());

  expect(page.querySelector('label')!.htmlFor).toBe(input.id);
  expect(input.getAttribute('aria-invalid')).toBe('false');
  expect(description()).toEqual(['At least 8 characters']);

  page.querySelector('button')!.click();
  await fixture.whenStable();
  expect(fixture.componentInstance.sent).toBe(false);
  expect(document.activeElement).toBe(input);
  expect(input.getAttribute('aria-invalid')).toBe('true');
  expect(description()).toEqual(['At least 8 characters', 'Password is required.']);
});
