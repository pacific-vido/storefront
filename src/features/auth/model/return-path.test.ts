import { describe, expect, it } from "vitest";
import { authPathWithReturn, authReturnLabel, readAuthReturnPath } from "./return-path";

describe("auth return path", () => {
  it("allows only the invitation page and keeps the token out of the return path", () => {
    expect(readAuthReturnPath("?returnUrl=%2Finvitations%2Faccept")).toBe("/invitations/accept");
    expect(readAuthReturnPath("")).toBeNull();
    expect(readAuthReturnPath("?returnUrl=%2Fdashboard")).toBeNull();
    expect(readAuthReturnPath("?returnUrl=https%3A%2F%2Fevil.example")).toBeNull();
    expect(readAuthReturnPath("?returnUrl=%2F%2Fevil.example")).toBeNull();
    expect(readAuthReturnPath("?returnUrl=%2Finvitations%2Faccept%3Ftoken%3Dsecret")).toBeNull();
    expect(authPathWithReturn("/login", "/invitations/accept")).toBe("/login?returnUrl=%2Finvitations%2Faccept");
    expect(authPathWithReturn("/register", null)).toBe("/register");
    expect(authReturnLabel("/invitations/accept")).toBe("Return to invitation");
    expect(authReturnLabel("/admin")).toBeNull();
  });
});
