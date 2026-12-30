import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../../core/auth';
import { DEVICE_TYPES, deviceLabel, formatAgo } from '../../core/congestion';
import { AdminLive, DeviceType, Sensor } from '../../core/models';
import { apiResource } from '../../core/resource';
import { canSubmit, Notice } from '../../core/ui-state';
import { Field } from '../../ui/field';
import { Icon } from '../../ui/icon';
import { Modal } from '../../ui/modal';

@Component({
  selector: 'app-sensors',
  imports: [Field, FormsModule, Icon, Modal],
  template: `
    <div class="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 tabindex="-1" class="text-3xl font-bold">Sensor nodes</h1>
        <p class="text-muted">ESP32 and HC-SR04 devices in the prototype.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        @if (live.data()?.canSimulate) {
          <button type="button" class="btn btn-ghost" [attr.aria-disabled]="busy()" (click)="simulate()">
            Simulate readings
          </button>
        }
        <button type="button" class="btn btn-primary" (click)="openAdd()">Add sensor</button>
      </div>
    </div>
    @if (live.error() || (!modalOpen() && error()); as message) {
      <p role="alert" class="error mb-4">{{ message }}</p>
    }
    <div class="table-wrap" role="region" aria-label="Sensor nodes table" tabindex="0">
      <table>
        <thead>
          <tr>
            <th scope="col">Node ID</th>
            <th scope="col">Type</th>
            <th scope="col">Location</th>
            <th scope="col">Last reading</th>
            <th scope="col">Battery</th>
            <th scope="col">Signal</th>
            <th scope="col">Status</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (s of live.data()?.sensors; track s.id) {
            <tr>
              <th scope="row" class="font-mono whitespace-nowrap">{{ s.id }}</th>
              <td>{{ deviceLabel(s.type) }}</td>
              <td>{{ nameOf(s.location_code) }}</td>
              <td class="whitespace-nowrap">{{ formatAgo(s.ago) }}</td>
              <td>
                @if (s.battery === null) {
                  —
                } @else if (s.battery < 20) {
                  <span class="flex items-center gap-1 font-semibold whitespace-nowrap text-danger">
                    <app-icon name="alert" [size]="16" />{{ s.battery }}% low
                  </span>
                } @else {
                  {{ s.battery }}%
                }
              </td>
              <td>{{ s.signal ?? '—' }}</td>
              <td>
                <span
                  class="flex items-center gap-1 font-semibold whitespace-nowrap"
                  [class.text-danger]="s.status === 'Offline'"
                >
                  @if (s.status === 'Online') {
                    <app-icon name="check" [size]="16" />
                  } @else if (s.status === 'Offline') {
                    <app-icon name="alert" [size]="16" />
                  }
                  {{ s.status }}
                </span>
              </td>
              <td>
                <button type="button" class="btn btn-ghost btn-sm" (click)="openConfigure(s)">
                  Configure&ngsp;<span class="sr-only">{{ s.id }}</span>
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="8" class="text-center text-muted">
                {{ live.data() ? 'No devices yet. Register a location, then choose “Add sensor”.' : 'Loading…' }}
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>

    @if (adding()) {
      <app-modal heading="Add sensor" (closed)="adding.set(false)">
        @if (locations().length === 0) {
          <p>No locations registered yet. Add one in Locations first.</p>
        } @else {
          <form #form="ngForm" class="space-y-4" (ngSubmit)="add(form, $event)">
            <app-field label="Location">
              <select class="field" name="location" required [(ngModel)]="location">
                @for (l of locations(); track l.code) {
                  <option [value]="l.code">{{ l.code }} — {{ l.name }}</option>
                }
              </select>
            </app-field>
            <app-field label="Device type">
              <select class="field" name="type" [(ngModel)]="type">
                @for (t of deviceTypes; track t.value) {
                  <option [value]="t.value">{{ t.label }}</option>
                }
              </select>
            </app-field>
            @if (type() === 'ultrasonic') {
              <app-field label="Max capacity" hint="Vehicles per minute" formatHint="Use a whole number.">
                <input
                  class="field" type="number" name="capacity" [min]="1" step="1" pattern="[0-9]+" required
                  [(ngModel)]="capacity"
                />
              </app-field>
            }
            <p class="text-sm text-muted">
              The node ID is created automatically. Readings appear once the node is online.
            </p>
            @if (error()) {
              <p role="alert" class="error">{{ error() }}</p>
            }
            <div class="flex flex-wrap justify-end gap-2 pt-2">
              <button type="button" class="btn btn-ghost" (click)="adding.set(false)">Cancel</button>
              <button class="btn btn-primary" [attr.aria-disabled]="busy()">Add sensor</button>
            </div>
          </form>
        }
      </app-modal>
    }

    @if (configuring(); as s) {
      <app-modal [heading]="confirming() ? 'Remove sensor?' : 'Configure sensor'" (closed)="configuring.set(null)">
        @if (confirming()) {
          <p>
            Remove <span class="font-mono font-bold">{{ s.id }}</span
            >? All of its stored readings are deleted too. This cannot be undone.
          </p>
          @if (error()) {
            <p role="alert" class="error mt-3">{{ error() }}</p>
          }
          <div class="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" class="btn btn-ghost" (click)="confirming.set(false)">Cancel</button>
            <button type="button" class="btn btn-danger" [attr.aria-disabled]="busy()" (click)="remove(s)">
              Remove sensor
            </button>
          </div>
        } @else {
          <dl class="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt class="text-muted">Node ID</dt>
            <dd class="font-mono font-bold">{{ s.id }}</dd>
            <dt class="text-muted">Type</dt>
            <dd>{{ deviceLabel(s.type) }}</dd>
            <dt class="text-muted">Location</dt>
            <dd>{{ nameOf(s.location_code) }}</dd>
          </dl>
          <form #form="ngForm" class="space-y-4" (ngSubmit)="save(s, form, $event)">
            @if (s.type === 'ultrasonic') {
              <app-field label="Max capacity" hint="Vehicles per minute" formatHint="Use a whole number.">
                <input
                  class="field" type="number" name="capacity" [min]="1" step="1" pattern="[0-9]+" required
                  [(ngModel)]="capacity"
                />
              </app-field>
            }
            @if (error()) {
              <p role="alert" class="error">{{ error() }}</p>
            }
            <div class="flex flex-wrap justify-end gap-2 pt-2">
              <button type="button" class="btn btn-ghost mr-auto text-danger" (click)="confirming.set(true)">
                Remove sensor
              </button>
              <button type="button" class="btn btn-ghost" (click)="configuring.set(null)">Close</button>
              @if (s.type === 'ultrasonic') {
                <button class="btn btn-primary" [attr.aria-disabled]="busy()">Save</button>
              }
            </div>
          </form>
        }
      </app-modal>
    }
  `,
})
export class SensorsPage {
  private readonly http = inject(HttpClient);
  private readonly notice = inject(Notice);
  protected readonly live = apiResource<AdminLive>('/api/admin/live', 5000);
  protected readonly locations = computed(() => this.live.data()?.locations ?? []);
  protected readonly deviceTypes = DEVICE_TYPES;
  protected readonly deviceLabel = deviceLabel;
  protected readonly formatAgo = formatAgo;

  protected readonly adding = signal(false);
  protected readonly configuring = signal<Sensor | null>(null);
  protected readonly confirming = signal(false);
  protected readonly modalOpen = computed(() => this.adding() || this.configuring() !== null);
  protected readonly location = signal('');
  protected readonly type = signal<DeviceType>('esp32');
  protected readonly capacity = signal<number | null>(20);
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected nameOf(code: string) {
    return this.locations().find((l) => l.code === code)?.name ?? 'Unassigned';
  }

  protected openAdd() {
    this.error.set('');
    this.location.set(this.locations()[0]?.code ?? '');
    this.type.set('esp32');
    this.capacity.set(20);
    this.adding.set(true);
  }

  protected openConfigure(sensor: Sensor) {
    this.error.set('');
    this.confirming.set(false);
    this.capacity.set(sensor.max_capacity);
    this.configuring.set(sensor);
  }

  protected async add(form: NgForm, event: Event) {
    if (!canSubmit(form, event)) return;
    const body = { location_code: this.location(), type: this.type(), max_capacity: this.capacity() };
    if (await this.run('Sensor added.', () => firstValueFrom(this.http.post('/api/admin/sensors', body)))) {
      this.adding.set(false);
    }
  }

  protected async save(sensor: Sensor, form: NgForm, event: Event) {
    if (sensor.type !== 'ultrasonic' || !canSubmit(form, event)) return;
    const body = { max_capacity: this.capacity() };
    if (await this.run(`${sensor.id} saved.`, () => firstValueFrom(this.http.put(`/api/admin/sensors/${sensor.id}`, body)))) {
      this.configuring.set(null);
    }
  }

  protected async remove(sensor: Sensor) {
    if (await this.run(`${sensor.id} removed.`, () => firstValueFrom(this.http.delete(`/api/admin/sensors/${sensor.id}`)))) {
      this.configuring.set(null);
    }
  }

  protected simulate() {
    return this.run('Readings simulated.', () => firstValueFrom(this.http.post('/api/admin/sensors/simulate', {})));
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
