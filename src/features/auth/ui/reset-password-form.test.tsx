// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken, resetApiClientForTests, setAccessToken } from "@/shared";
import { ONE_TIME_MARKER, resetOneTimeLinkForTests } from "../model/one-time-link";
import { ResetPasswordForm } from "./reset-password-form";

const TOKEN = "BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc";
const PASSWORD = "correct-horse-1";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: React.ReactNode }) => <a href={href}>{children}</a>,
}));

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function expectSecretHidden(secret: string) {
  expect(document.body.textContent ?? "").not.toContain(secret);
  expect(window.location.href).not.toContain(secret);
  expect(JSON.stringify(window.history.state)).not.toContain(secret);
  expect(document.cookie).not.toContain(secret);
  for (const method of ["log", "info", "debug", "warn", "error"] as const) {
    const calls = vi.mocked(console[method]).mock.calls.flat().map((value) => String(value)).join(" ");
    expect(calls).not.toContain(secret);
  }
}

describe("reset password form", () => {
  const storageWrites: string[] = [];

  beforeEach(() => {
    storageWrites.length = 0;
    resetOneTimeLinkForTests();
    resetApiClientForTests();
    window.history.replaceState(null, "", "/reset-password");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(console, "debug").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      storageWrites.push(`${key}=${value}`);
    });
  });

  afterEach(() => {
    cleanup();
    resetOneTimeLinkForTests();
    resetApiClientForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("explains a missing token without calling the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<ResetPasswordForm />);
    expect(await screen.findByText("Open the password reset link from your email.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to sign in" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("link", { name: "Request a new reset link" }).getAttribute("href")).toBe(
      "/forgot-password",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a malformed token and removes it from the URL", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    window.history.replaceState(null, "", "/reset-password?token=not-a-token");
    render(
      <StrictMode>
        <ResetPasswordForm />
      </StrictMode>,
    );
    expect(await screen.findByText("This password reset link is not valid.")).toBeTruthy();
    expect(window.location.search).toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
    expectSecretHidden("not-a-token");
  });

  it("checks the new password before calling the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    window.history.replaceState(null, "", `/reset-password?token=${TOKEN}`);
    render(<ResetPasswordForm />);
    const form = await screen.findByRole("form", { name: "Reset password" });
    expect(window.location.search).toBe("");
    expect(screen.getByText("Use 12–128 characters.")).toBeTruthy();
    expect((screen.getByLabelText("New password") as HTMLInputElement).maxLength).toBe(128);

    fireEvent.click(screen.getAllByRole("button", { name: "Show password" })[0]!);
    expect((screen.getByLabelText("New password") as HTMLInputElement).type).toBe("text");

    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "short-pass" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "short-pass" } });
    fireEvent.submit(form);
    expect(screen.getByText("Password must be 12–128 characters.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("New password"), { target: { value: PASSWORD } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "correct-horse-2" } });
    fireEvent.submit(form);
    expect(screen.getByText("Passwords do not match.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    expectSecretHidden(TOKEN);
  });

  it("changes the password once and does not sign in", async () => {
    setAccessToken("memory-access-token");
    let calls = 0;
    let release: (response: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      expect(urlOf(input)).toBe("http://localhost:3000/api/auth/reset-password");
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
      expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN, newPassword: PASSWORD });
      return pending;
    });
    window.history.replaceState(null, "", `/reset-password?token=${TOKEN}`);
    render(
      <StrictMode>
        <ResetPasswordForm />
      </StrictMode>,
    );
    const form = await screen.findByRole("form", { name: "Reset password" });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: PASSWORD } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: PASSWORD } });
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(calls).toBe(1);
    release(jsonResponse(200, { message: "Password reset successfully. Please sign in again.", accessToken: "nope" }));

    expect(await screen.findByText("Password reset successfully. Please sign in again.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(screen.queryByLabelText("New password")).toBeNull();
    expect(calls).toBe(1);
    expect(getAccessToken()).toBe("memory-access-token");
    expect(window.history.state).toMatchObject({ [ONE_TIME_MARKER]: "password-reset" });
    expectSecretHidden(TOKEN);
    expectSecretHidden(PASSWORD);
    expect(storageWrites.join(" ")).not.toContain(TOKEN);
    expect(storageWrites.join(" ")).not.toContain(PASSWORD);

    cleanup();
    resetOneTimeLinkForTests();
    render(<ResetPasswordForm />);
    expect(await screen.findByText("Password reset successfully. Please sign in again.")).toBeTruthy();
    expect(calls).toBe(1);
  });

  it("shows an expired or reused link and offers a new one", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", () => {
      calls += 1;
      return jsonResponse(400, { message: `Password reset link is invalid or has expired. SMTP token=${TOKEN}` });
    });
    window.history.replaceState(null, "", `/reset-password?token=${TOKEN}`);
    render(<ResetPasswordForm />);
    const form = await screen.findByRole("form", { name: "Reset password" });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: PASSWORD } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: PASSWORD } });
    fireEvent.submit(form);

    expect(await screen.findByText("Password reset link is invalid or has expired.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Request a new reset link" }).getAttribute("href")).toBe(
      "/forgot-password",
    );
    expect(screen.queryByText("Password reset successfully. Please sign in again.")).toBeNull();
    expect(calls).toBe(1);
    expect(document.body.textContent).not.toContain("SMTP");
    expectSecretHidden(TOKEN);
    expect(getAccessToken()).toBeNull();
  });

  it("does not call the reset a success when the response is lost", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("SMTP timeout")));
    window.history.replaceState(null, "", `/reset-password?token=${TOKEN}`);
    render(<ResetPasswordForm />);
    const form = await screen.findByRole("form", { name: "Reset password" });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: PASSWORD } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: PASSWORD } });
    fireEvent.submit(form);

    expect(await screen.findByText(/If you set a new password, sign in with it/)).toBeTruthy();
    expect(screen.queryByText("Password reset successfully. Please sign in again.")).toBeNull();
    expect(screen.getByRole("link", { name: "Back to sign in" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("link", { name: "Request a new reset link" }).getAttribute("href")).toBe(
      "/forgot-password",
    );
    expect(document.body.textContent).not.toContain("SMTP");
    expectSecretHidden(PASSWORD);
  });

  it("keeps the link when the password matches the email and allows another try", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", (_input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      const body = JSON.parse(String(init?.body)) as { newPassword: string };
      if (calls === 1) {
        expect(body.newPassword).toBe("ada@example.com");
        return jsonResponse(400, { message: "password is invalid" });
      }
      expect(body.newPassword).toBe(PASSWORD);
      return jsonResponse(200, { message: "Password reset successfully. Please sign in again." });
    });
    window.history.replaceState(null, "", `/reset-password?token=${TOKEN}`);
    render(<ResetPasswordForm />);
    const form = await screen.findByRole("form", { name: "Reset password" });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "ada@example.com" } });
    fireEvent.submit(form);

    expect(
      await screen.findByText("Choose a password that is 12–128 characters and different from your email."),
    ).toBeTruthy();
    expect(screen.queryByText("password is invalid")).toBeNull();
    expect(calls).toBe(1);

    fireEvent.change(screen.getByLabelText("New password"), { target: { value: PASSWORD } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: PASSWORD } });
    fireEvent.submit(screen.getByRole("form", { name: "Reset password" }));
    expect(await screen.findByText("Password reset successfully. Please sign in again.")).toBeTruthy();
    expect(calls).toBe(2);
    expect(getAccessToken()).toBeNull();
  });
});
