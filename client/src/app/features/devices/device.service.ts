import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Device, DeviceInput, DevicePage, DeviceQuery } from '../../models/device.model';

// One method per /api/devices endpoint (architecture.md §6). The interceptor adds the token.
@Injectable({ providedIn: 'root' })
export class DeviceService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/devices`;

  list(query: DeviceQuery) {
    // Only send filters that are set: ?page=2&status=online, not ?page=2&status=&type=&q=
    let params = new HttpParams().set('page', query.page);
    if (query.status) params = params.set('status', query.status);
    if (query.type) params = params.set('type', query.type);
    if (query.q.trim()) params = params.set('q', query.q.trim());
    return this.http.get<DevicePage>(this.url, { params });
  }

  get(id: string) {
    return this.http.get<Device>(`${this.url}/${id}`);
  }

  create(input: DeviceInput) {
    return this.http.post<Device>(this.url, input);
  }

  update(id: string, input: DeviceInput) {
    return this.http.put<Device>(`${this.url}/${id}`, input);
  }

  remove(id: string) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  /** userId null = unassign. */
  assign(id: string, userId: string | null) {
    return this.http.patch<Device>(`${this.url}/${id}/assign`, { userId });
  }

  /** Demo only (DEMO_MODE=true on the server). down true = switch the device off. */
  simulate(id: string, down: boolean) {
    return this.http.patch<Device>(`${this.url}/${id}/simulate`, { down });
  }

  /** Demo only. The same for every device. */
  simulateAll(down: boolean) {
    return this.http.patch<{ updated: number }>(`${this.url}/simulate-all`, { down });
  }
}
