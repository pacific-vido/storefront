const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface RegisterDraft {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface RegisterPayload {
  displayName: string;
  email: string;
  password: string;
}

export interface LoginDraft {
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export type RegisterErrors = Partial<Record<keyof RegisterDraft, string>>;

export type LoginErrors = Partial<Record<keyof LoginDraft, string>>;

export function normalizeAuthEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function validateRegister(
  input: RegisterDraft,
): { ok: true; value: RegisterPayload } | { ok: false; errors: RegisterErrors } {
  const errors: RegisterErrors = {};
  const displayName = input.displayName.trim();
  const email = normalizeAuthEmail(input.email);
  const password = input.password;

  if (displayName.length < 1 || displayName.length > 60) {
    errors.displayName = "Display name must be 1–60 characters.";
  }
  if (!isEmail(email)) {
    errors.email = "Enter a valid email address.";
  }
  const passwordError = passwordProblem(password, email);
  if (passwordError) errors.password = passwordError;
  if (password !== input.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  if (errors.displayName || errors.email || errors.password || errors.confirmPassword) {
    return { ok: false, errors };
  }
  return { ok: true, value: { displayName, email, password } };
}

export function validateLogin(
  input: LoginDraft,
): { ok: true; value: LoginPayload } | { ok: false; errors: LoginErrors } {
  const errors: LoginErrors = {};
  const email = normalizeAuthEmail(input.email);
  if (!isEmail(email)) errors.email = "Enter a valid email address.";
  const passwordError = passwordProblem(input.password, email);
  if (passwordError) errors.password = passwordError;
  if (errors.email || errors.password) return { ok: false, errors };
  return { ok: true, value: { email, password: input.password } };
}

function isEmail(email: string): boolean {
  return email.length >= 3 && email.length <= 254 && EMAIL.test(email);
}

function passwordProblem(password: string, email: string): string | null {
  if (password.length < 12 || password.length > 128) {
    return "Password must be 12–128 characters.";
  }
  if (!/\S/.test(password)) return "Password must include a letter or number.";
  if (isEmail(email) && password.toLowerCase() === email) {
    return "Password must be different from your email.";
  }
  return null;
}
