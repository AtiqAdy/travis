import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { Status } from '../core/models';
import { StatusLabel } from './status';

it('gives every status its own shape and its name in words', async () => {
  const shapes = new Set<string>();
  for (const status of ['Free Flow', 'Moderate', 'Heavy', 'No data'] as Status[]) {
    const fixture = TestBed.createComponent(StatusLabel);
    fixture.componentRef.setInput('status', status);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent?.trim()).toBe(status);
    const shape = element.querySelector('svg')!.firstElementChild!;
    shapes.add(shape.tagName + shape.getAttribute('fill'));
  }
  expect(shapes.size).toBe(4);
});
