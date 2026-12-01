"use client";

import { resendVerification } from "../api/auth-api";
import { RESEND_SUCCESS } from "../model/messages";
import { NeutralEmailForm } from "./neutral-email-form";

export function ResendVerificationForm() {
  return (
    <NeutralEmailForm
      title="Resend verification email"
      description="Enter the email you used to create your account."
      formLabel="Resend verification email"
      successMessage={RESEND_SUCCESS}
      submitLabel="Send verification email"
      pendingLabel="Sending…"
      onRequest={resendVerification}
    />
  );
}
