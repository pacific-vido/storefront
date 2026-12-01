// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetApiClientForTests } from "@/shared";
import { ResendVerificationForm } from "./resend-verification-form";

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

describe("resend verification form", () => {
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

  it("does not submit an invalid email", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<ResendVerificationForm />);
    fireEvent.submit(screen.getByRole("form", { name: "Resend verification email" }));
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "not-an-email" } });
    fireEvent.submit(screen.getByRole("form", { name: "Resend verification email" }));
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("normalizes the email and shows one neutral result", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      expect(urlOf(input)).toBe("http://localhost:3000/api/auth/resend-verification");
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
      expect(JSON.parse(String(init?.body))).toEqual({ email: "ada@example.com" });
      return jsonResponse(200, { message: "mailbox user-42 exists SMTP" });
    });
    render(<ResendVerificationForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "  Ada@Example.com " } });
    const form = screen.getByRole("form", { name: "Resend verification email" });
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(await screen.findByText("If the account requires verification, an email will be sent.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(calls).toBe(1);
    expect(document.body.textContent).not.toContain("user-42");
    expect(document.body.textContent).not.toContain("SMTP");
    expect(document.body.textContent).not.toContain("exists");
  });

  it("starts a 60 second cooldown after the neutral response", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    vi.stubGlobal("fetch", () => jsonResponse(200, { message: "ok" }));
    render(<ResendVerificationForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.submit(screen.getByRole("form", { name: "Resend verification email" }));

    expect(await screen.findByText("If the account requires verification, an email will be sent.")).toBeTruthy();
    expect(screen.getByText("You can request another email in 60 seconds.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Send verification email" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.submit(screen.getByRole("form", { name: "Resend verification email" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(59_000);
    });
    expect(screen.getByText("You can request another email in 1 second.")).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(screen.queryByText(/You can request another email in/)).toBeNull();
    expect((screen.getByRole("button", { name: "Send verification email" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows a rate limit without the success message", async () => {
    vi.stubGlobal("fetch", () => jsonResponse(429, { message: "SMTP retry later user-42" }));
    render(<ResendVerificationForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.submit(screen.getByRole("form", { name: "Resend verification email" }));

    expect(await screen.findByText("Too many attempts. Wait a moment and try again.")).toBeTruthy();
    expect(screen.queryByText("If the account requires verification, an email will be sent.")).toBeNull();
    expect(document.body.textContent).not.toContain("SMTP");
    expect(document.body.textContent).not.toContain("user-42");
    expect((screen.getByRole("button", { name: "Send verification email" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("lets a network error be tried again", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", () => {
      calls += 1;
      if (calls === 1) return Promise.reject(new Error("SMTP offline"));
      return jsonResponse(200, { message: "ok" });
    });
    render(<ResendVerificationForm />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.submit(screen.getByRole("form", { name: "Resend verification email" }));

    expect(await screen.findByText("We couldn't reach Pacificvido. Check your connection and try again.")).toBeTruthy();
    expect(document.body.textContent).not.toContain("SMTP");
    fireEvent.submit(screen.getByRole("form", { name: "Resend verification email" }));
    expect(await screen.findByText("If the account requires verification, an email will be sent.")).toBeTruthy();
    expect(calls).toBe(2);
  });
});
