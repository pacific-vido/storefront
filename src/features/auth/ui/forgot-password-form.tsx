"use client";

import { forgotPassword } from "../api/auth-api";
import { FORGOT_SUCCESS } from "../model/messages";
import { NeutralEmailForm } from "./neutral-email-form";

export function ForgotPasswordForm() {
  return (
    <NeutralEmailForm
      title="Forgot password"
      description="Enter the email for your Pacificvido account."
      formLabel="Forgot password"
      successMessage={FORGOT_SUCCESS}
      submitLabel="Send reset link"
      pendingLabel="Sending…"
      onRequest={forgotPassword}
    />
  );
}
