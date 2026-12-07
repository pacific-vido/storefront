// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, LoginForm, resetAuthSessionForTests, useAuth } from "@/features/auth";
import { getAccessToken } from "@/shared";
import { ThemeProvider, Toaster, clearToasts } from "@/shared/ui";
import { ProfileScreen } from "./profile-screen";

const replace = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace }),
  usePathname: () => "/profile",
}));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: React.ReactNode }) => <a href={href}>{children}</a>,
}));

const user = {
  id: "6d5f6c1a-1c2b-4d3e-8f90-123456789abc",
  email: "ada@example.com",
  displayName: "Ada",
  globalRole: "USER",
  emailVerified: true,
  passwordHash: "secret-hash",
  avatarBucket: "bucket",
  avatarStorageKey: "storage-key",
};

const calls: Array<{ url: string; method: string; body: unknown; authorization: string | null }> = [];

const handler: {
  me: typeof user;
  refreshStatus: number;
  patchStatus: number;
  passwordStatus: number;
  passwordMessage: string;
  passwordMode: "ok" | "network" | "timeout";
} = {
  me: user,
  refreshStatus: 200,
  patchStatus: 200,
  passwordStatus: 200,
  passwordMessage: "error",
  passwordMode: "ok",
};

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

function installFetch() {
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = urlOf(input);
    const body = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;
    calls.push({
      url,
      method: init?.method ?? "GET",
      body,
      authorization: new Headers(init?.headers).get("Authorization"),
    });
    if (url.endsWith("/api/auth/refresh")) {
      if (handler.refreshStatus !== 200) return jsonResponse(handler.refreshStatus, { message: "Unauthorized" });
      return jsonResponse(200, {
        accessToken: "memory-access-token",
        tokenType: "Bearer",
        expiresIn: 900,
        user: handler.me,
      });
    }
    if (url.endsWith("/api/auth/me")) {
      if (new Headers(init?.headers).get("Authorization") !== "Bearer memory-access-token") {
        return jsonResponse(401, { message: "Unauthorized" });
      }
      return jsonResponse(200, handler.me);
    }
    if (url.endsWith("/api/users/me")) {
      if (handler.patchStatus !== 200) {
        return jsonResponse(handler.patchStatus, { message: "displayName is invalid", stack: "PrismaClientKnownRequestError" });
      }
      const displayName =
        body && typeof body === "object" && typeof (body as { displayName?: unknown }).displayName === "string"
          ? (body as { displayName: string }).displayName
          : handler.me.displayName;
      return jsonResponse(200, { ...handler.me, displayName, passwordHash: "secret-hash" });
    }
    if (url.endsWith("/api/auth/change-password")) {
      if (handler.passwordMode === "network") return Promise.reject(new TypeError("Failed to fetch"));
      if (handler.passwordMode === "timeout") return Promise.reject(new DOMException("Aborted", "AbortError"));
      if (handler.passwordStatus === 200) {
        return jsonResponse(200, { message: "Password changed successfully. Please sign in again." });
      }
      return jsonResponse(handler.passwordStatus, {
        message: handler.passwordMessage,
        stack: "PrismaClientKnownRequestError",
      });
    }
    if (url.endsWith("/api/auth/logout")) return jsonResponse(200, { message: "Logged out successfully." });
    return jsonResponse(500, { message: "PrismaClientKnownRequestError" });
  });
}

function count(suffix: string): number {
  return calls.filter((call) => call.url.endsWith(suffix)).length;
}

/** Same session snapshot the workspace header renders. */
function SessionHeader() {
  const auth = useAuth();
  return <header>{auth.user?.displayName}</header>;
}

function renderProfile(withSessionHeader = false) {
  return render(
    <ThemeProvider>
      <Toaster />
      <AuthProvider>
        {withSessionHeader ? <SessionHeader /> : null}
        <ProfileScreen />
      </AuthProvider>
    </ThemeProvider>,
  );
}

async function openProfile() {
  renderProfile();
  expect(await screen.findByRole("heading", { name: "Profile" })).toBeTruthy();
}

function typeName(value: string) {
  fireEvent.change(screen.getByLabelText("Display name"), { target: { value } });
}

function typePassword(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submitPasswords(current: string, next: string, confirm = next) {
  typePassword("Current password", current);
  typePassword("New password", next);
  typePassword("Confirm new password", confirm);
  fireEvent.submit(screen.getByRole("form", { name: "Change password" }));
}

describe("profile", () => {
  beforeEach(() => {
    replace.mockReset();
    calls.length = 0;
    handler.me = user;
    handler.refreshStatus = 200;
    handler.patchStatus = 200;
    handler.passwordStatus = 200;
    handler.passwordMessage = "error";
    handler.passwordMode = "ok";
    resetAuthSessionForTests();
    clearToasts();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3000");
    installFetch();
  });

  afterEach(() => {
    cleanup();
    resetAuthSessionForTests();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows a loading state and redirects when no session exists", async () => {
    let release: (response: Response) => void = () => {};
    vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => {
      release = resolve;
    }));
    renderProfile();

    expect(screen.getByRole("status").textContent).toContain("Loading your session");
    expect(screen.queryByText("ada@example.com")).toBeNull();
    expect(screen.queryByText(user.id)).toBeNull();
    expect(replace).not.toHaveBeenCalled();

    release(jsonResponse(401, { message: "Unauthorized", accessToken: "memory-access-token" }));
    await screen.findByText("Redirecting to sign in…");
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/login");
    });
    expect(document.body.textContent).not.toContain("ada@example.com");
    expect(document.body.textContent).not.toContain("memory-access-token");
  });

  it("shows the signed-in profile and keeps email read-only", async () => {
    await openProfile();

    expect(screen.getByText("Manage your personal information and account security.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Personal information" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Security" })).toBeTruthy();
    expect(screen.getAllByText("Ada").length).toBeGreaterThan(0);
    expect(screen.getByText("Member")).toBeTruthy();
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.queryByRole("button", { name: "Log out" })).toBeNull();
    expect(screen.queryByText("Administration")).toBeNull();
    expect(screen.queryByRole("link", { name: "Back to dashboard" })).toBeNull();
    expect(screen.getByText("Verified")).toBeTruthy();
    expect(screen.getByText("AD")).toBeTruthy();
    const email = screen.getByLabelText("Email address") as HTMLInputElement;
    expect(email.readOnly).toBe(true);
    expect(email.disabled).toBe(false);
    expect(email.value).toBe("ada@example.com");
    expect(email.type).not.toBe("email");
    expect(screen.getByText("Email address cannot be changed.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Update password" })).toBeTruthy();
    expect(
      screen.getByText("For security reasons, you will need to sign in again after changing your password."),
    ).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement).disabled).toBe(true);
    const text = document.body.textContent ?? "";
    expect(text).not.toContain(user.id);
    expect(text).not.toContain("USER");
    expect(text).not.toContain("passwordHash");
    expect(text).not.toContain("secret-hash");
    expect(text).not.toContain("avatarBucket");
    expect(text).not.toContain("avatarStorageKey");
    expect(text).not.toContain("memory-access-token");
  });

  it("links an unverified address to a new verification email", async () => {
    handler.me = { ...user, emailVerified: false };
    await openProfile();

    expect(screen.getByText("Unverified")).toBeTruthy();
    expect(screen.queryByText(/Email not verified/)).toBeNull();
    expect(screen.getByRole("link", { name: "Resend verification email" }).getAttribute("href")).toBe(
      "/resend-verification",
    );
  });

  it("saves a trimmed display name and updates the signed-in account", async () => {
    renderProfile(true);
    expect(await screen.findByRole("heading", { name: "Profile" })).toBeTruthy();
    let release: (response: Response) => void = () => {};
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlOf(input);
      const body = init?.body ? (JSON.parse(String(init.body)) as { displayName?: string }) : null;
      calls.push({
        url,
        method: init?.method ?? "GET",
        body,
        authorization: new Headers(init?.headers).get("Authorization"),
      });
      if (!url.endsWith("/api/users/me")) return jsonResponse(500, { message: "unexpected" });
      return new Promise<Response>((resolve) => {
        release = () => resolve(jsonResponse(200, { ...user, displayName: body?.displayName, passwordHash: "secret-hash" }));
      });
    });

    typeName("  Ada Lovelace  ");
    expect((screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.submit(screen.getByRole("form", { name: "Edit profile" }));

    expect((await screen.findByRole("button", { name: "Saving…" }) as HTMLButtonElement).disabled).toBe(true);
    const patch = calls.filter((call) => call.url.endsWith("/api/users/me"));
    expect(patch).toHaveLength(1);
    expect(patch[0]?.body).toEqual({ displayName: "Ada Lovelace" });
    expect(patch[0]?.authorization).toBe("Bearer memory-access-token");
    expect(count("/api/auth/refresh")).toBe(1);
    expect(count("/api/auth/logout")).toBe(0);

    release(jsonResponse(200, {}));
    expect(await screen.findByText("Display name saved.")).toBeTruthy();
    expect(screen.getAllByText("Ada Lovelace").length).toBeGreaterThan(0);
    expect(within(screen.getByRole("banner")).getByText("Ada Lovelace")).toBeTruthy();
    expect((screen.getByLabelText("Display name") as HTMLInputElement).value).toBe("Ada Lovelace");
    expect((screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement).disabled).toBe(true);
    expect(count("/api/auth/refresh")).toBe(1);
    expect(getAccessToken()).toBe("memory-access-token");
    expect(document.body.textContent).not.toContain("secret-hash");
  });

  it("does not request a profile update when the name is unchanged, empty, or too long", async () => {
    await openProfile();
    const before = count("/api/users/me");

    fireEvent.submit(screen.getByRole("form", { name: "Edit profile" }));
    typeName("  Ada  ");
    fireEvent.submit(screen.getByRole("form", { name: "Edit profile" }));
    expect(count("/api/users/me")).toBe(before);

    typeName("   ");
    expect((screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(screen.getByRole("form", { name: "Edit profile" }));
    expect(await screen.findByText("Display name must be 1–60 characters.")).toBeTruthy();

    typeName("a".repeat(61));
    expect((screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(screen.getByRole("form", { name: "Edit profile" }));
    expect(screen.getAllByText("Display name must be 1–60 characters.").length).toBeGreaterThan(0);
    expect(count("/api/users/me")).toBe(before);
  });

  it("shows a profile update failure without the server payload", async () => {
    handler.patchStatus = 500;
    await openProfile();
    typeName("Ada Lovelace");
    fireEvent.submit(screen.getByRole("form", { name: "Edit profile" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Something went wrong. Try again.");
    expect(document.body.textContent).not.toContain("Prisma");
    expect(document.body.textContent).not.toContain("displayName is invalid");
    expect(getAccessToken()).toBe("memory-access-token");
    expect(screen.getByText("Ada")).toBeTruthy();
  });

  it("shows an administrator role without the technical name", async () => {
    handler.me = { ...user, globalRole: "SUPER_ADMIN" };
    await openProfile();

    expect(screen.getByText("Administrator")).toBeTruthy();
    expect(document.body.textContent).not.toContain("SUPER_ADMIN");
  });

  it("cancels a display name edit without a request", async () => {
    await openProfile();
    typeName("Grace Hopper");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect((screen.getByLabelText("Display name") as HTMLInputElement).value).toBe("Ada");
    expect(count("/api/users/me")).toBe(0);
  });

  it("changes the password, clears the session, and does not refresh or log out", async () => {
    const storageWrites: string[] = [];
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      storageWrites.push(`${key}=${value}`);
    });
    const logs: unknown[] = [];
    for (const method of ["log", "info", "debug", "warn", "error"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        logs.push(args);
      });
    }

    const view = renderProfile();
    expect(await screen.findByRole("heading", { name: "Profile" })).toBeTruthy();
    const current = screen.getByLabelText("Current password") as HTMLInputElement;
    expect(current.value).toBe("");
    expect(current.type).toBe("password");
    const refreshes = count("/api/auth/refresh");

    typePassword("Current password", "correct-horse!");
    fireEvent.click(screen.getByRole("button", { name: "Show current password" }));
    expect(current.type).toBe("text");
    expect(current.value).toBe("correct-horse!");
    typePassword("New password", "correct-horse-2");
    typePassword("Confirm new password", "correct-horse-2");
    fireEvent.submit(screen.getByRole("form", { name: "Change password" }));

    await screen.findByText("Redirecting to sign in…");
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/login");
    });
    const passwordCalls = calls.filter((call) => call.url.endsWith("/api/auth/change-password"));
    expect(passwordCalls).toEqual([
      {
        url: "http://localhost:3000/api/auth/change-password",
        method: "POST",
        body: { currentPassword: "correct-horse!", newPassword: "correct-horse-2" },
        authorization: "Bearer memory-access-token",
      },
    ]);
    expect(count("/api/auth/refresh")).toBe(refreshes);
    expect(count("/api/auth/logout")).toBe(0);
    expect(getAccessToken()).toBeNull();

    view.rerender(
      <ThemeProvider>
        <Toaster />
        <AuthProvider>
          <LoginForm />
        </AuthProvider>
      </ThemeProvider>,
    );
    expect(await screen.findByText("Password updated. Please sign in again.")).toBeTruthy();
    expect(count("/api/auth/refresh")).toBe(refreshes);
    expect(count("/api/auth/logout")).toBe(0);
    const dumped = `${JSON.stringify(storageWrites)} ${JSON.stringify(logs)} ${document.body.textContent ?? ""}`;
    expect(dumped).not.toContain("correct-horse");
    expect(dumped).not.toContain("memory-access-token");
    expect(dumped).not.toContain("secret-hash");
    expect(localStorage.getItem("accessToken")).toBeNull();
    expect(sessionStorage.getItem("accessToken")).toBeNull();
  });

  it("shows a wrong current password without ending the session", async () => {
    handler.passwordStatus = 400;
    handler.passwordMessage = "Current password is incorrect.";
    await openProfile();
    submitPasswords("correct-horse!", "correct-horse-2");

    expect(await screen.findByText("Current password is incorrect.")).toBeTruthy();
    expect(document.body.textContent).not.toContain("PrismaClientKnownRequestError");
    expect(getAccessToken()).toBe("memory-access-token");
    expect(replace).not.toHaveBeenCalled();
    expect(count("/api/auth/logout")).toBe(0);
  });

  it("blocks a repeated, mismatched, or short password before calling the API", async () => {
    await openProfile();
    const before = calls.length;

    submitPasswords("correct-horse!", "correct-horse!");
    expect(await screen.findByText("New password must be different from the current password.")).toBeTruthy();

    submitPasswords("correct-horse!", "correct-horse-2", "correct-horse-3");
    expect(await screen.findByText("Passwords do not match.")).toBeTruthy();

    submitPasswords("correct-horse!", "short-pass");
    expect(await screen.findByText("Password must be 12–128 characters.")).toBeTruthy();
    expect(calls).toHaveLength(before);
  });

  it("explains a concurrent password change and can return to sign in without logout", async () => {
    handler.passwordStatus = 409;
    handler.passwordMessage = "PrismaClientKnownRequestError: deadlock";
    await openProfile();
    const refreshes = count("/api/auth/refresh");
    submitPasswords("correct-horse!", "correct-horse-2");

    expect(await screen.findByText("Password could not be changed. Please sign in again.")).toBeTruthy();
    expect(document.body.textContent).not.toContain("Prisma");
    expect(getAccessToken()).toBe("memory-access-token");
    expect(replace).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Sign in again" }));
    await screen.findByText("Redirecting to sign in…");
    expect(replace).toHaveBeenCalledWith("/login");
    expect(getAccessToken()).toBeNull();
    expect(count("/api/auth/refresh")).toBe(refreshes);
    expect(count("/api/auth/logout")).toBe(0);
  });

  it("shows the rate limit without the server payload", async () => {
    handler.passwordStatus = 429;
    handler.passwordMessage = "Too many requests. secret-user";
    await openProfile();
    submitPasswords("correct-horse!", "correct-horse-2");

    expect(await screen.findByText("Too many attempts. Wait a moment and try again.")).toBeTruthy();
    expect(document.body.textContent).not.toContain("secret-user");
    expect(getAccessToken()).toBe("memory-access-token");
    expect(replace).not.toHaveBeenCalled();
  });

  it("does not claim the password stayed the same when the network fails", async () => {
    handler.passwordMode = "network";
    await openProfile();
    const refreshes = count("/api/auth/refresh");
    submitPasswords("correct-horse!", "correct-horse-2");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("couldn't confirm whether the password changed");
    expect(alert.textContent).not.toContain("unchanged");
    expect(alert.textContent).not.toContain("was not changed");
    expect(screen.getByRole("link", { name: "Forgot password" }).getAttribute("href")).toBe("/forgot-password");
    expect(getAccessToken()).toBe("memory-access-token");
    expect(count("/api/auth/refresh")).toBe(refreshes);
    expect(count("/api/auth/logout")).toBe(0);

    fireEvent.click(screen.getByRole("button", { name: "Sign in again" }));
    await screen.findByText("Redirecting to sign in…");
    expect(getAccessToken()).toBeNull();
    expect(count("/api/auth/refresh")).toBe(refreshes);
    expect(count("/api/auth/logout")).toBe(0);
  });

  it("treats a lost slow response as uncertain and does not refresh", async () => {
    await openProfile();
    const refreshes = count("/api/auth/refresh");
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => {
      const controller = new AbortController();
      controller.abort();
      return controller.signal;
    });
    handler.passwordMode = "timeout";
    submitPasswords("correct-horse!", "correct-horse-2");

    expect(await screen.findByText(/couldn't confirm whether the password changed/)).toBeTruthy();
    expect(getAccessToken()).toBe("memory-access-token");
    expect(count("/api/auth/refresh")).toBe(refreshes);
    expect(count("/api/auth/logout")).toBe(0);
  });

  it("hides a server failure and keeps the session", async () => {
    handler.passwordStatus = 500;
    handler.passwordMessage = "PrismaClientKnownRequestError: Invocation";
    await openProfile();
    submitPasswords("correct-horse!", "correct-horse-2");

    expect(await screen.findByText("Something went wrong. Try again.")).toBeTruthy();
    expect(document.body.textContent).not.toContain("Prisma");
    expect(getAccessToken()).toBe("memory-access-token");
    expect(replace).not.toHaveBeenCalled();
  });

  it("ends a rejected session without restoring it", async () => {
    const view = renderProfile();
    expect(await screen.findByRole("heading", { name: "Profile" })).toBeTruthy();
    handler.refreshStatus = 401;
    handler.passwordStatus = 401;
    handler.passwordMessage = "Unauthorized";
    submitPasswords("correct-horse!", "correct-horse-2");

    await screen.findByText("Redirecting to sign in…");
    expect(getAccessToken()).toBeNull();
    expect(count("/api/auth/logout")).toBe(0);
    expect(count("/api/auth/change-password")).toBe(1);
    expect(replace).toHaveBeenCalledWith("/login");

    view.rerender(
      <ThemeProvider>
        <Toaster />
        <AuthProvider>
          <LoginForm />
        </AuthProvider>
      </ThemeProvider>,
    );
    expect(await screen.findByText("Your session has ended. Please sign in again.")).toBeTruthy();
    expect(screen.queryByText("Password updated. Please sign in again.")).toBeNull();
  });
});
