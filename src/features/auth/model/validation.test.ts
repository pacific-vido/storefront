import { describe, expect, it } from "vitest";
import { validateLogin, validateRegister } from "./validation";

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
