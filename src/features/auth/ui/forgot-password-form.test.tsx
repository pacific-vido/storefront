// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetApiClientForTests } from "@/shared";
import { ForgotPasswordForm } from "./forgot-password-form";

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

describe("forgot password form", () => {
  beforeEach(() => {
    resetApiClientForTests();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
  });

  afterEach(() => {
    cleanup();
    resetApiClientForTests();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("shows the same neutral result for any accepted email", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      expect(urlOf(input)).toBe("http://localhost:3000/api/auth/forgot-password");
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
      expect(JSON.parse(String(init?.body))).toEqual({ email: "ada@example.com" });
      return jsonResponse(200, { message: "Unknown email user-42 SMTP sent" });
    });
    render(<ForgotPasswordForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "  Ada@Example.com " } });
    const form = screen.getByRole("form", { name: "Forgot password" });
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(
      await screen.findByText("If an eligible account exists, password reset instructions will be sent."),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(calls).toBe(1);
    expect(document.body.textContent).not.toContain("Unknown email");
    expect(document.body.textContent).not.toContain("user-42");
    expect(document.body.textContent).not.toContain("SMTP");
  });

  it("does not submit an invalid email", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<ForgotPasswordForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada-example" } });
    fireEvent.submit(screen.getByRole("form", { name: "Forgot password" }));
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("starts a 60 second cooldown after the neutral response", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    vi.stubGlobal("fetch", () => jsonResponse(200, { message: "ok" }));
    render(<ForgotPasswordForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.submit(screen.getByRole("form", { name: "Forgot password" }));

    expect(await screen.findByText("You can request another email in 60 seconds.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Send reset link" }) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.queryByText(/You can request another email in/)).toBeNull();
    expect((screen.getByRole("button", { name: "Send reset link" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows a rate limit without promising an email", async () => {
    vi.stubGlobal("fetch", () => jsonResponse(429, { message: "SMTP quota user-42" }));
    render(<ForgotPasswordForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.submit(screen.getByRole("form", { name: "Forgot password" }));

    expect(await screen.findByText("Too many attempts. Wait a moment and try again.")).toBeTruthy();
    expect(screen.queryByText(/password reset instructions will be sent/)).toBeNull();
    expect(document.body.textContent).not.toContain("SMTP");
  });

  it("lets a network error be tried again", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", () => {
      calls += 1;
      if (calls === 1) return Promise.reject(new Error("failed to fetch SMTP"));
      return jsonResponse(200, { message: "ok" });
    });
    render(<ForgotPasswordForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.submit(screen.getByRole("form", { name: "Forgot password" }));

    expect(await screen.findByText("We couldn't reach Pacificvido. Check your connection and try again.")).toBeTruthy();
    fireEvent.submit(screen.getByRole("form", { name: "Forgot password" }));
    expect(
      await screen.findByText("If an eligible account exists, password reset instructions will be sent."),
    ).toBeTruthy();
    expect(calls).toBe(2);
    expect(document.body.textContent).not.toContain("SMTP");
  });
});
