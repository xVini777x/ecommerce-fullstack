import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AuthResponse,
  CsrfTokenResponse,
  LoginRequest,
  LoginResponse,
  MfaConfirmRequest,
  MfaDisableRequest,
  MfaEnrollResponse,
  MfaStatusResponse,
  MfaVerifyRequest,
  RegisterRequest,
} from '../models/auth.models';

@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/auth`;
  // Required so the browser stores/sends the HttpOnly refresh cookie.
  private readonly cookieOptions = { withCredentials: true };

  /**
   * Fetches the CSRF token and forces the backend to set the readable
   * XSRF-TOKEN cookie before any state-changing request is sent.
   */
  csrf(): Observable<CsrfTokenResponse> {
    return this.http.get<CsrfTokenResponse>(`${this.baseUrl}/csrf`, this.cookieOptions);
  }

  login(payload: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.baseUrl}/login`, payload, this.cookieOptions);
  }

  register(payload: RegisterRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/register`, payload, this.cookieOptions);
  }

  refresh(): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/refresh`, null, this.cookieOptions);
  }

  logout(): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/logout`, null, this.cookieOptions);
  }

  verifyMfa(payload: MfaVerifyRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/mfa/verify`, payload, this.cookieOptions);
  }

  enrollMfa(): Observable<MfaEnrollResponse> {
    return this.http.post<MfaEnrollResponse>(
      `${this.baseUrl}/mfa/enroll`,
      null,
      this.cookieOptions,
    );
  }

  confirmMfa(payload: MfaConfirmRequest): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/mfa/confirm`, payload, this.cookieOptions);
  }

  disableMfa(payload: MfaDisableRequest): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/mfa/disable`, payload, this.cookieOptions);
  }

  getMfaStatus(): Observable<MfaStatusResponse> {
    return this.http.get<MfaStatusResponse>(`${this.baseUrl}/mfa/status`, this.cookieOptions);
  }
}
