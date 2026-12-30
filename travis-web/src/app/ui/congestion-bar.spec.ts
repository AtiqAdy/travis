import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { CongestionBar } from './congestion-bar';

it('is as wide as the congestion percentage', async () => {
  const fixture = TestBed.createComponent(CongestionBar);
  fixture.componentRef.setInput('pct', 42);
  fixture.componentRef.setInput('color', 'red');
  await fixture.whenStable();
  const bar = fixture.nativeElement.querySelector('div > div > div') as HTMLElement;
  expect(bar.style.transform).toBe('scaleX(0.42)');
});
