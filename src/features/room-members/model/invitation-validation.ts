import type { InvitableRoomRole } from "@/entities/room";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface InvitationDraft {
  email: string;
  role: string;
}

export interface InvitationErrors {
  email: string | null;
  role: string | null;
}

export function normalizeInvitationEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function validateInvitationDraft(
  input: InvitationDraft,
): { ok: true; value: { email: string; role: InvitableRoomRole } } | { ok: false; errors: InvitationErrors } {
  const email = normalizeInvitationEmail(input.email);
  let emailError: string | null = null;
  if (email.length === 0) emailError = "Enter an email address.";
  else if (email.length > 254 || !EMAIL.test(email)) emailError = "Enter a valid email address.";

  if (input.role !== "EDITOR" && input.role !== "VIEWER") {
    return { ok: false, errors: { email: emailError, role: "Choose a role." } };
  }
  if (emailError) return { ok: false, errors: { email: emailError, role: null } };
  return { ok: true, value: { email, role: input.role } };
}
