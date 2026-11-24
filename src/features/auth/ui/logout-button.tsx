"use client";

import { useRef, useState } from "react";
import { Button } from "@/shared/ui";
import { signOut } from "../model/session-store";

export function LogoutButton() {
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);

  async function onClick() {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    try {
      await signOut();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant="secondary"
      aria-busy={pending || undefined}
      disabled={pending}
      onClick={() => void onClick()}
    >
      {pending ? "Signing out…" : "Log out"}
    </Button>
  );
}
