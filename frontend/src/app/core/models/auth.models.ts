export type Role = 'ADMIN' | 'CUSTOMER';

export interface AuthUser {
  name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  tokenType: string;
  email: string;
  name: string;
  role: Role;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
}

export interface CsrfTokenResponse {
  token: string;
  headerName: string;
}
