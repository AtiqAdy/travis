import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../../core/auth';
import { colorOf, suggestCode } from '../../core/congestion';
import { AdminLive, TrafficLocation } from '../../core/models';
import { apiResource } from '../../core/resource';
import { canSubmit, Notice } from '../../core/ui-state';
import { CongestionBar } from '../../ui/congestion-bar';
import { Field } from '../../ui/field';
import { Modal } from '../../ui/modal';
import { StatusLabel } from '../../ui/status';

interface LocationForm {
  editing: boolean;
  code: string;
  name: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
}

@Component({
  selector: 'app-locations',
  imports: [CongestionBar, Field, FormsModule, Modal, StatusLabel],
  template: `
    <div class="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 tabindex="-1" class="text-3xl font-bold">Monitored locations</h1>
        <p class="text-muted">Roads and areas tracked by TRAVIS sensor nodes.</p>
      </div>
      <button type="button" class="btn btn-primary" (click)="add()">Add location</button>
    </div>
    @if (live.error()) {
      <p role="alert" class="error mb-4">{{ live.error() }}</p>
    }
    <div class="table-wrap" role="region" aria-label="Monitored locations table" tabindex="0">
      <table>
        <thead>
          <tr>
            <th scope="col">ID</th>
            <th scope="col">Location</th>
            <th scope="col">Vehicles</th>
            <th scope="col">Congestion</th>
            <th scope="col">Status</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (l of locations(); track l.code) {
            <tr>
              <td class="font-mono font-bold">{{ l.code }}</td>
              <th scope="row">
                {{ l.name }}
                <span class="block text-xs font-normal text-muted">{{ l.latitude }}, {{ l.longitude }}</span>
              </th>
              <td>{{ l.hasData ? l.vehicles : '—' }}</td>
              <td>
                <div class="flex min-w-40 items-center gap-3">
                  <app-congestion-bar class="flex-1" [pct]="l.pct" [color]="color(l.status)" />
                  <span class="w-10">{{ l.hasData ? l.pct + '%' : '—' }}</span>
                </div>
              </td>
              <td><app-status [status]="l.status" /></td>
              <td>
                <div class="flex gap-2">
                  <button type="button" class="btn btn-ghost btn-sm" (click)="edit(l)">
                    Edit&ngsp;<span class="sr-only">{{ l.name }}</span>
                  </button>
                  <button type="button" class="btn btn-ghost btn-sm text-danger" (click)="askRemove(l)">
                    Remove&ngsp;<span class="sr-only">{{ l.name }}</span>
                  </button>
                </div>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6" class="text-center text-muted">
                {{ live.data() ? 'No locations yet. Choose “Add location” to register one.' : 'Loading…' }}
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    @if (form(); as f) {
      <app-modal [heading]="f.editing ? 'Edit location' : 'Add location'" (closed)="form.set(null)">
        <form #ngf="ngForm" class="space-y-4" (ngSubmit)="save(f, ngf, $event)">
          <app-field label="Location name">
            <input
              class="field" name="name" maxlength="120" required
              [ngModel]="f.name" (ngModelChange)="rename(f, $event)"
            />
          </app-field>
          <app-field
            label="Location ID"
            [hint]="'Used in device IDs, e.g. ESP32-' + (f.code.toUpperCase() || 'C') + '-A. Cannot be changed later.'"
            formatHint="Use 1 to 4 letters or numbers."
          >
            <input
              class="field uppercase" name="code" maxlength="4" pattern="[A-Za-z0-9]{1,4}" required
              [disabled]="f.editing" [(ngModel)]="f.code" (input)="codeTouched = true"
            />
          </app-field>
          <app-field label="Description (optional)">
            <input class="field" name="description" maxlength="255" [(ngModel)]="f.description" />
          </app-field>
          <p class="text-sm text-muted">
            For the position, right-click the spot in Google Maps and click the coordinates to copy them.
          </p>
          <div class="grid gap-4 sm:grid-cols-2">
            <app-field label="Latitude">
              <input
                class="field" type="number" step="any" name="latitude" [min]="-90" [max]="90" required
                [(ngModel)]="f.latitude"
              />
            </app-field>
            <app-field label="Longitude">
              <input
                class="field" type="number" step="any" name="longitude" [min]="-180" [max]="180" required
                [(ngModel)]="f.longitude"
              />
            </app-field>
          </div>
          @if (error()) {
            <p role="alert" class="error">{{ error() }}</p>
          }
          <div class="flex flex-wrap justify-end gap-2 pt-2">
            <button type="button" class="btn btn-ghost" (click)="form.set(null)">Cancel</button>
            <button class="btn btn-primary" [attr.aria-disabled]="busy()">
              {{ f.editing ? 'Save changes' : 'Add location' }}
            </button>
          </div>
        </form>
      </app-modal>
    }

    @if (removing(); as l) {
      <app-modal heading="Remove location?" (closed)="removing.set(null)">
        <p>Remove {{ l.name }}? This cannot be undone.</p>
        @if (error()) {
          <p role="alert" class="error mt-3">{{ error() }}</p>
        }
        <div class="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" class="btn btn-ghost" (click)="removing.set(null)">Cancel</button>
          <button type="button" class="btn btn-danger" [attr.aria-disabled]="busy()" (click)="remove(l)">
            Remove location
          </button>
        </div>
      </app-modal>
    }
  `,
})
export class LocationsPage {
  private readonly http = inject(HttpClient);
  private readonly notice = inject(Notice);
  protected readonly live = apiResource<AdminLive>('/api/admin/live', 5000);
  protected readonly locations = computed(() => this.live.data()?.locations ?? []);
  protected readonly color = colorOf;
  protected readonly form = signal<LocationForm | null>(null);
  protected readonly removing = signal<TrafficLocation | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected codeTouched = false;

  protected add() {
    this.error.set('');
    this.codeTouched = false;
    this.form.set({ editing: false, code: '', name: '', description: '', latitude: null, longitude: null });
  }

  protected edit({ code, name, description, latitude, longitude }: TrafficLocation) {
    this.error.set('');
    this.form.set({ editing: true, code, name, description, latitude, longitude });
  }

  // While adding, keep suggesting an ID from the name until the admin types their own
  protected rename(form: LocationForm, name: string) {
    form.name = name;
    if (!form.editing && !this.codeTouched) {
      form.code = suggestCode(name, this.locations().map((l) => l.code));
    }
  }

  protected askRemove(location: TrafficLocation) {
    this.error.set('');
    this.removing.set(location);
  }

  protected async save({ editing, ...form }: LocationForm, ngForm: NgForm, event: Event) {
    if (!canSubmit(ngForm, event)) return;
    const body = { ...form, code: form.code.toUpperCase() };
    const done = await this.run(`${form.name} saved.`, () =>
      firstValueFrom(
        editing
          ? this.http.put(`/api/admin/locations/${body.code}`, body)
          : this.http.post('/api/admin/locations', body),
      ),
    );
    if (done) this.form.set(null);
  }

  protected async remove(location: TrafficLocation) {
    if (await this.run(`${location.name} removed.`, () =>
      firstValueFrom(this.http.delete(`/api/admin/locations/${location.code}`)))) {
      this.removing.set(null);
    }
  }

  private async run(message: string, action: () => Promise<unknown>) {
    if (this.busy()) return false;
    this.busy.set(true);
    this.error.set('');
    this.notice.message.set('');
    try {
      await action();
      await this.live.refresh();
      this.notice.message.set(message);
      return true;
    } catch (err) {
      this.error.set(errorText(err));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
