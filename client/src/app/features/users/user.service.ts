import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { User, UserInput } from '../../models/user.model';

// One method per /api/users endpoint (architecture.md §6). The interceptor adds the token.
@Injectable({ providedIn: 'root' })
export class UserService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/users`;

  list() {
    return this.http.get<User[]>(this.url);
  }

  create(input: UserInput) {
    return this.http.post<User>(this.url, input);
  }

  update(id: string, input: UserInput) {
    return this.http.put<User>(`${this.url}/${id}`, input);
  }

  remove(id: string) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
