// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken } from "@/shared";
import { AuthProvider } from "./auth-provider";
import { RegisterForm } from "./register-form";
import { resetAuthSessionForTests } from "../model/session-store";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
}));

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

describe("register form", () => {
  beforeEach(() => {
    replace.mockReset();
    resetAuthSessionForTests();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
  });

  afterEach(() => {
    cleanup();
    resetAuthSessionForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("shows validation and does not submit an empty form", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      return jsonResponse(urlOf(input).includes("/register") ? 500 : 401, { message: "Unauthorized" });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <AuthProvider>
        <RegisterForm />
      </AuthProvider>,
    );

    const form = await screen.findByRole("form", { name: "Create account" });
    fireEvent.submit(form);

    expect(screen.getByText("Display name must be 1–60 characters.")).toBeTruthy();
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(screen.getByText("Password must be 12–128 characters.")).toBeTruthy();
    expect(screen.queryByText("Passwords do not match.")).toBeNull();
    expect(fetchMock.mock.calls.some(([input]) => urlOf(input).includes("/register"))).toBe(false);
  });

  it("shows a mismatch and keeps the passwords untrimmed", async () => {
    vi.stubGlobal("fetch", () => jsonResponse(401, { message: "Unauthorized" }));
    render(
      <AuthProvider>
        <RegisterForm />
      </AuthProvider>,
    );
    await screen.findByRole("form", { name: "Create account" });
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "correct-horses" } });
    fireEvent.submit(screen.getByRole("form", { name: "Create account" }));

    expect(screen.getByText("Passwords do not match.")).toBeTruthy();
    expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe("correct-horse");
  });

  it("registers once and shows the verification message without signing in", async () => {
    const storageWrites: string[] = [];
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      storageWrites.push(`${key}=${value}`);
    });
    let registerCalls = 0;
    let release: (response: Response) => void = () => {};
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlOf(input);
      if (url.endsWith("/api/auth/refresh")) return jsonResponse(401, { message: "Unauthorized" });
      if (url.endsWith("/api/auth/register")) {
        registerCalls += 1;
        expect(new Headers(init?.headers).get("Authorization")).toBeNull();
        expect(JSON.parse(String(init?.body))).toEqual({
          displayName: "Ada",
          email: "ada@example.com",
          password: "  correct-horse",
        });
        return pending;
      }
      if (url.includes("/api/auth/login")) throw new Error("login was called");
      return jsonResponse(500, { message: "Registration could not be completed" });
    });

    render(
      <AuthProvider>
        <RegisterForm />
      </AuthProvider>,
    );
    await screen.findByRole("form", { name: "Create account" });
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "  Ada  " } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "Ada@Example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "  correct-horse" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "  correct-horse" } });
    const password = screen.getByLabelText("Password") as HTMLInputElement;
    expect(password.type).toBe("password");
    fireEvent.click(screen.getAllByRole("button", { name: "Show password" })[0]!);
    expect(password.type).toBe("text");

    const form = screen.getByRole("form", { name: "Create account" });
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(registerCalls).toBe(1);

    release(jsonResponse(201, { message: "Registration successful. Please verify your email." }));
    expect(await screen.findByText("Check your email for a verification link.")).toBeTruthy();
    expect(getAccessToken()).toBeNull();
    expect(replace).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("Registration successful");
    expect(storageWrites.some((entry) => entry.includes("correct-horse") || entry.includes("access"))).toBe(false);
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("link", { name: "Resend verification email" }).getAttribute("href")).toBe(
      "/resend-verification",
    );
  });
});
