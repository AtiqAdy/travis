import {
  Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, signal, viewChild,
} from '@angular/core';
import * as L from 'leaflet';
import { colorVar } from '../core/congestion';
import { Status, TrafficLocation } from '../core/models';

const SHAPES: Record<Status, string> = {
  'Free Flow': '<circle cx="8" cy="8" r="6"/>',
  Moderate: '<path d="M8 1.5L15 14H1z"/>',
  Heavy: '<rect x="2" y="2" width="12" height="12"/>',
  'No data': '<circle cx="8" cy="8" r="5" fill="none" stroke-width="2"/>',
};

/** OpenStreetMap map with a road sign for each location: status shape, status colour and congestion. */
@Component({
  selector: 'app-map',
  host: { class: 'flex flex-col' },
  template: `
    <div #box class="isolate min-h-80 flex-1 rounded-xl border border-line" role="region" aria-label="Map of monitored roads"></div>
    @if (failed()) {
      <p class="mt-2 text-sm text-muted">Map images could not be loaded. The list shows the same traffic data.</p>
    }
  `,
})
export class TrafficMap {
  readonly locations = input.required<TrafficLocation[]>();
  protected readonly failed = signal(false);
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private readonly map = signal<L.Map | null>(null);
  private readonly markers = new Map<string, L.Marker>();
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private fitted = '';

  constructor() {
    afterNextRender(() => {
      const map = L.map(this.box().nativeElement, {
        scrollWheelZoom: false, // the wheel keeps scrolling the page
        zoomAnimation: !this.calm,
        fadeAnimation: !this.calm,
        markerZoomAnimation: !this.calm,
      }).setView([1.4655, 110.429], 15);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      })
        .on('tileerror', () => this.failed.set(true))
        .on('tileload', () => this.failed.set(false))
        .addTo(map);
      this.map.set(map);
    });
    effect(() => {
      const map = this.map();
      if (map) this.draw(map, this.locations());
    });
    inject(DestroyRef).onDestroy(() => this.map()?.remove());
  }

  /** Moves the map to one location and opens its details. */
  show(code: string) {
    const marker = this.markers.get(code);
    const map = this.map();
    if (!marker || !map) return;
    map.setView(marker.getLatLng(), 16, { animate: !this.calm });
    marker.openPopup();
    this.box().nativeElement.scrollIntoView({ block: 'nearest', behavior: this.calm ? 'auto' : 'smooth' });
  }

  private draw(map: L.Map, locations: TrafficLocation[]) {
    const codes = new Set(locations.map((l) => l.code));
    for (const [code, marker] of this.markers) {
      if (!codes.has(code)) {
        marker.remove();
        this.markers.delete(code);
      }
    }
    for (const l of locations) {
      let marker = this.markers.get(l.code);
      if (!marker) {
        const sign = document.createElement('div');
        sign.className = 'map-sign';
        marker = L.marker([l.latitude, l.longitude], { icon: L.divIcon({ html: sign, className: '', iconSize: [0, 0] }) })
          .bindPopup(document.createElement('div'), {
            offset: [0, -36],
            // Fits beside the zoom buttons on a phone
            maxWidth: Math.min(240, map.getSize().x - 130),
            autoPanPaddingTopLeft: [64, 12],
          })
          .addTo(map);
        this.markers.set(l.code, marker);
      }
      marker.setLatLng([l.latitude, l.longitude]);
      this.update(marker, l);
    }
    // Show every location, but only when the set of locations changes, so it never undoes the visitor's own view
    const key = [...codes].sort().join();
    if (locations.length && key !== this.fitted) {
      this.fitted = key;
      map.fitBounds(L.latLngBounds(locations.map((l) => [l.latitude, l.longitude])), {
        padding: [72, 72], maxZoom: 16, animate: false,
      });
    }
  }

  /** Changes the existing sign in place, so an open popup and keyboard focus survive each refresh. */
  private update(marker: L.Marker, l: TrafficLocation) {
    const value = l.hasData ? `${l.pct}%` : 'No data';
    const element = marker.getElement()!;
    element.setAttribute('aria-label', `${l.name}: ${l.hasData ? `${value}, ${l.status}` : value}`);
    const sign = element.querySelector('.map-sign')!;
    const color = `var(${colorVar(l.status)})`;
    // Only fixed shapes are inserted as markup. Names and values are always set as text.
    sign.innerHTML = `<svg width="22" height="22" viewBox="-3 -3 22 22"><rect x="-3" y="-3" width="22" height="22" rx="4" style="fill:var(--surface)"/><g style="fill:${color};stroke:${color}">${SHAPES[l.status]}</g></svg><span></span>`;
    sign.querySelector('span')!.textContent = value;

    const popup = marker.getPopup()!.getContent() as HTMLElement;
    popup.replaceChildren();
    const lines = [l.name, l.hasData ? `${value} congested, ${l.status}` : 'No recent reading', l.description];
    lines.filter(Boolean).forEach((text, i) => {
      const line = document.createElement(i === 0 ? 'strong' : 'p');
      line.textContent = text;
      popup.append(line);
    });
  }
}
