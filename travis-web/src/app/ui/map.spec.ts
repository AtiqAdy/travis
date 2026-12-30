import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { TrafficLocation } from '../core/models';
import { TrafficMap } from './map';

const road = (over: Partial<TrafficLocation>): TrafficLocation => ({
  code: 'C', name: 'Junction', description: '', latitude: 1.46, longitude: 110.42,
  vehicles: 3, hasData: true, pct: 80, status: 'Heavy', ...over,
});

it('names each sign for screen readers, updates it in place and never runs names as HTML', async () => {
  const fixture = TestBed.createComponent(TrafficMap);
  fixture.componentRef.setInput('locations', [road({ name: '<img src=x>' }), road({ code: 'E', name: 'Gate' })]);
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  const signs = () => [...page.querySelectorAll('.leaflet-marker-icon')];
  expect(signs().map((s) => s.getAttribute('aria-label'))).toEqual(['<img src=x>: 80%, Heavy', 'Gate: 80%, Heavy']);
  expect(page.querySelector('img[src="x"]')).toBeNull();

  const [first] = signs();
  fixture.componentRef.setInput('locations', [road({ hasData: false, status: 'No data' })]);
  await fixture.whenStable();
  expect(signs()).toEqual([first]);
  expect(first.getAttribute('aria-label')).toBe('Junction: No data');
});
