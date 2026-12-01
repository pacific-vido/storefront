import { describe, expect, it } from "vitest";
import { validateChangePassword, validateDisplayName, validateEmailAddress, validateLogin, validateRegister, validateResetPassword } from "./validation";

const password = "correct-horse";

describe("registration validation", () => {
  it("trims the name and email and keeps the password as typed", () => {
    const result = validateRegister({
      displayName: "  Ada Lovelace  ",
      email: "  Ada@Example.com ",
      password: "  correct-horse",
      confirmPassword: "  correct-horse",
    });

    expect(result).toEqual({
      ok: true,
      value: {
        displayName: "Ada Lovelace",
        email: "ada@example.com",
        password: "  correct-horse",
      },
    });
  });

  it("rejects an empty name, a bad email, a short password, and a mismatch", () => {
    const result = validateRegister({
      displayName: "   ",
      email: "ada-example",
      password: "short",
      confirmPassword: "other-password",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.displayName).toBe("Display name must be 1–60 characters.");
      expect(result.errors.email).toBe("Enter a valid email address.");
      expect(result.errors.password).toBe("Password must be 12–128 characters.");
      expect(result.errors.confirmPassword).toBe("Passwords do not match.");
    }
  });

  it("rejects a password that matches the email or is only spaces", () => {
    const same = validateRegister({
      displayName: "Ada",
      email: "ada@example.com",
      password: "ada@example.com",
      confirmPassword: "ada@example.com",
    });
    expect(same.ok).toBe(false);
    if (!same.ok) expect(same.errors.password).toBe("Password must be different from your email.");

    const blank = validateRegister({
      displayName: "Ada",
      email: "ada@example.com",
      password: "            ",
      confirmPassword: "            ",
    });
    expect(blank.ok).toBe(false);
    if (!blank.ok) expect(blank.errors.password).toBe("Password must include a letter or number.");
  });

  it("enforces the 60 and 128 character limits", () => {
    const name = "a".repeat(60);
    const longPassword = "a".repeat(128);
    expect(
      validateRegister({
        displayName: name,
        email: "ada@example.com",
        password: longPassword,
        confirmPassword: longPassword,
      }).ok,
    ).toBe(true);

    const tooLong = validateRegister({
      displayName: `${name}b`,
      email: "ada@example.com",
      password: `${longPassword}b`,
      confirmPassword: `${longPassword}b`,
    });
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) {
      expect(tooLong.errors.displayName).toBeTruthy();
      expect(tooLong.errors.password).toBe("Password must be 12–128 characters.");
    }
  });
});

describe("email validation", () => {
  it("trims and lowercases a valid address", () => {
    expect(validateEmailAddress("  Ada@Example.com ")).toEqual({ ok: true, email: "ada@example.com" });
  });

  it("rejects an address without a domain", () => {
    expect(validateEmailAddress("ada-example")).toEqual({
      ok: false,
      error: "Enter a valid email address.",
    });
  });
});

describe("password reset validation", () => {
  it("keeps the new password exactly as typed", () => {
    expect(validateResetPassword({ password: "  correct-horse", confirmPassword: "  correct-horse" })).toEqual({
      ok: true,
      password: "  correct-horse",
    });
  });

  it("rejects a short password, a blank password, a mismatch, and a 129 character password", () => {
    const short = validateResetPassword({ password: "short-pass", confirmPassword: "short-pass" });
    expect(short.ok).toBe(false);
    if (!short.ok) expect(short.errors.password).toBe("Password must be 12–128 characters.");

    const blank = validateResetPassword({ password: "            ", confirmPassword: "            " });
    expect(blank.ok).toBe(false);
    if (!blank.ok) expect(blank.errors.password).toBe("Password must include a letter or number.");

    const mismatch = validateResetPassword({ password: "correct-horse", confirmPassword: "correct-horses" });
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) expect(mismatch.errors.confirmPassword).toBe("Passwords do not match.");

    const longPassword = "a".repeat(129);
    const long = validateResetPassword({ password: longPassword, confirmPassword: longPassword });
    expect(long.ok).toBe(false);
    if (!long.ok) expect(long.errors.password).toBe("Password must be 12–128 characters.");
  });
});

describe("profile validation", () => {
  it("trims a new display name and keeps password characters as typed", () => {
    expect(validateDisplayName("  Ada Lovelace  ", "Ada")).toEqual({ ok: true, displayName: "Ada Lovelace" });
    expect(
      validateChangePassword(
        {
          currentPassword: "correct-horse!",
          newPassword: "  correct-horse-2",
          confirmPassword: "  correct-horse-2",
        },
        "ada@example.com",
      ),
    ).toEqual({
      ok: true,
      currentPassword: "correct-horse!",
      newPassword: "  correct-horse-2",
    });
  });

  it("rejects an empty name, a long name, and an unchanged name", () => {
    expect(validateDisplayName("   ", "Ada")).toEqual({
      ok: false,
      error: "Display name must be 1–60 characters.",
    });
    expect(validateDisplayName("a".repeat(61), "Ada")).toEqual({
      ok: false,
      error: "Display name must be 1–60 characters.",
    });
    expect(validateDisplayName("  Ada  ", "Ada")).toEqual({ ok: false, error: null });
  });

  it("rejects a missing current password, a short password, a repeat, and a mismatch", () => {
    const missing = validateChangePassword(
      { currentPassword: "", newPassword: "correct-horse-2", confirmPassword: "correct-horse-2" },
      "ada@example.com",
    );
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.errors.currentPassword).toBe("Enter your current password.");

    const short = validateChangePassword(
      { currentPassword: "correct-horse!", newPassword: "short-pass", confirmPassword: "short-pass" },
      "ada@example.com",
    );
    expect(short.ok).toBe(false);
    if (!short.ok) expect(short.errors.newPassword).toBe("Password must be 12–128 characters.");

    const same = validateChangePassword(
      { currentPassword: "correct-horse!", newPassword: "correct-horse!", confirmPassword: "correct-horse!" },
      "ada@example.com",
    );
    expect(same.ok).toBe(false);
    if (!same.ok) expect(same.errors.newPassword).toBe("New password must be different from the current password.");

    const mismatch = validateChangePassword(
      { currentPassword: "correct-horse!", newPassword: "correct-horse-2", confirmPassword: "correct-horse-3" },
      "ada@example.com",
    );
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) expect(mismatch.errors.confirmPassword).toBe("Passwords do not match.");
  });
});

describe("login validation", () => {
  it("accepts a trimmed email and an untrimmed password", () => {
    expect(validateLogin({ email: " Ada@Example.com ", password: `${password} ` })).toEqual({
      ok: true,
      value: { email: "ada@example.com", password: `${password} ` },
    });
  });

  it("asks for a valid email and a long enough password", () => {
    const result = validateLogin({ email: "not-an-email", password: "short" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.email).toBe("Enter a valid email address.");
      expect(result.errors.password).toBe("Password must be 12–128 characters.");
    }
  });
});
