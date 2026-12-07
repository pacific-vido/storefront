// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { captureInvitationToken, readInvitationToken, resetInvitationTokenForTests } from "./invitation-token";

const token = "a".repeat(43);

describe("invitation token memory", () => {
  afterEach(() => {
    resetInvitationTokenForTests();
    window.history.replaceState(null, "", "/invitations/accept");
  });

  it("keeps a valid token in memory and removes it from the address", () => {
    const writes: string[] = [];
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      writes.push(`${key}=${value}`);
    });
    window.history.replaceState({ token, nested: { token } }, "", `/invitations/accept?token=${token}`);
    expect(captureInvitationToken()).toBe("ready");
    expect(readInvitationToken()).toBe(token);
    expect(window.location.search).not.toContain("token");
    expect(window.location.href).not.toContain(token);
    expect(JSON.stringify(window.history.state)).not.toContain(token);
    expect(writes.some((entry) => entry.includes(token))).toBe(false);
    expect(captureInvitationToken()).toBe("ready");
  });

  it("does not keep a malformed token or send it later", () => {
    window.history.replaceState(null, "", "/invitations/accept?token=short");
    expect(captureInvitationToken()).toBe("malformed");
    expect(captureInvitationToken()).toBe("malformed");
    expect(readInvitationToken()).toBeNull();
    expect(window.location.search).not.toContain("token");
  });

  it("reports a missing token when this tab never captured one", () => {
    window.history.replaceState(null, "", "/invitations/accept");
    expect(captureInvitationToken()).toBe("missing");
    expect(readInvitationToken()).toBeNull();
  });
});
