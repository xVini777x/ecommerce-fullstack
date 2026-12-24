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

/** Returned by login (HTTP 202) when the account has MFA enabled. */
export interface MfaRequiredResponse {
  mfaRequired: boolean;
  mfaToken: string;
}

export type LoginResponse = AuthResponse | MfaRequiredResponse;

export function isMfaRequired(response: LoginResponse): response is MfaRequiredResponse {
  return 'mfaRequired' in response && response.mfaRequired;
}

export interface MfaVerifyRequest {
  mfaToken: string;
  code: string;
}

export interface MfaEnrollResponse {
  secret: string;
  otpauthUri: string;
}

export interface MfaConfirmRequest {
  code: string;
}

export interface MfaDisableRequest {
  password: string;
  code: string;
}

export interface MfaStatusResponse {
  enabled: boolean;
}
