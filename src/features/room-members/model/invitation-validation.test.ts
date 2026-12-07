import { describe, expect, it } from "vitest";
import { validateInvitationDraft } from "./invitation-validation";

describe("invitation draft", () => {
  it("requires an email and a member role", () => {
    expect(validateInvitationDraft({ email: "  ", role: "" })).toEqual({
      ok: false,
      errors: { email: "Enter an email address.", role: "Choose a role." },
    });
    expect(validateInvitationDraft({ email: "not-an-email", role: "VIEWER" }).ok).toBe(false);
    expect(validateInvitationDraft({ email: "ada@example.com", role: "OWNER" }).ok).toBe(false);
  });

  it("normalizes a valid editor invitation", () => {
    expect(validateInvitationDraft({ email: "  Grace@Example.com ", role: "EDITOR" })).toEqual({
      ok: true,
      value: { email: "grace@example.com", role: "EDITOR" },
    });
  });
});
