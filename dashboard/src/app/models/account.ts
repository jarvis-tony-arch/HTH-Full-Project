// Account shapes. Mirrors backend/app/schemas.py (UserOut, AuthResponse,
// SignupRequest, LoginRequest) and the rules in services/auth_service.py.

export interface User {
  readonly id: number;
  readonly name: string;
  readonly email: string;
}

/** POST /auth/signup and POST /auth/login. */
export interface AuthResponse {
  readonly token: string;
  readonly user: User;
}

export interface SignInRequest {
  readonly email: string;
  readonly password: string;
}

export interface SignUpRequest extends SignInRequest {
  readonly name: string;
}

/** Signup rules, copied from auth_service.problem_with_signup. */
export const ACCOUNT_RULES = {
  nameMaxLength: 60,
  passwordMinLength: 8,
  passwordMaxLength: 200,
  /** Same pattern as auth_service.EMAIL_RE (applied to the trimmed, lowercased email). */
  emailPattern: /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/,
} as const;
