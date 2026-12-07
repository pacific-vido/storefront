"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { endLocalSession, getAuthSnapshot, refreshCurrentAccount, useAuth } from "@/features/auth";
import {
  acceptRoomInvitation,
  captureInvitationToken,
  clearInvitationToken,
  getInvitationTokenServerSnapshot,
  getInvitationTokenSnapshot,
  markInvitationTokenMissing,
  memberErrorMessage,
  readInvitationToken,
  subscribeInvitationToken,
} from "@/features/room-members";
import { queueRoomNotice } from "@/features/rooms";
import { ApiError } from "@/shared";
import { Button, StatusPanel } from "@/shared/ui";

const SIGN_IN_PATH = "/login?returnUrl=%2Finvitations%2Faccept";
const RESEND_PATH = "/resend-verification?returnUrl=%2Finvitations%2Faccept";

type AcceptPhase = "idle" | "accepting" | "invalid" | "retryable";

export function AcceptInvitationScreen() {
  const auth = useAuth();
  const router = useRouter();
  const tokenState = useSyncExternalStore(
    subscribeInvitationToken,
    getInvitationTokenSnapshot,
    getInvitationTokenServerSnapshot,
  );
  const [phase, setPhase] = useState<AcceptPhase>("idle");
  const [failure, setFailure] = useState<string | null>(null);
  const [verifyNote, setVerifyNote] = useState<string | null>(null);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const replaceRef = useRef(router.replace);
  const runRef = useRef(0);
  const terminalRef = useRef<AcceptPhase | null>(null);
  const sentToLogin = useRef(false);

  useEffect(() => {
    replaceRef.current = router.replace;
  }, [router]);

  useEffect(() => {
    captureInvitationToken();
  }, []);

  useEffect(() => {
    if (tokenState !== "ready" || terminalRef.current) return;
    if (auth.status === "initializing") return;
    if (auth.status !== "authenticated" || !auth.user) {
      if (!sentToLogin.current) {
        sentToLogin.current = true;
        replaceRef.current(SIGN_IN_PATH);
      }
      return;
    }
    if (!auth.user.emailVerified) return;
    const token = readInvitationToken();
    if (!token) {
      markInvitationTokenMissing();
      return;
    }
    const run = ++runRef.current;
    const userId = auth.user.id;
    void acceptRoomInvitation(token).then(
      (room) => {
        if (run !== runRef.current || getAuthSnapshot().user?.id !== userId) return;
        clearInvitationToken();
        queueRoomNotice("Invitation accepted.");
        replaceRef.current(`/rooms/${room.id}`);
      },
      (error: unknown) => {
        if (run !== runRef.current || getAuthSnapshot().user?.id !== userId) return;
        if (error instanceof ApiError && error.kind === "unauthorized") {
          endLocalSession("session-ended");
          sentToLogin.current = false;
          replaceRef.current(SIGN_IN_PATH);
          return;
        }
        if (isRetryable(error)) {
          terminalRef.current = "retryable";
          setPhase("retryable");
          setFailure(memberErrorMessage(error));
          return;
        }
        clearInvitationToken();
        terminalRef.current = "invalid";
        setPhase("invalid");
        setFailure(memberErrorMessage(error));
      },
    );
    return () => {
      runRef.current += 1;
    };
  }, [attempt, auth.status, auth.user, tokenState]);

  async function recheckEmail() {
    if (checkingEmail) return;
    setCheckingEmail(true);
    setVerifyNote(null);
    try {
      const account = await refreshCurrentAccount();
      if (account && !account.emailVerified) setVerifyNote("Email is still not confirmed.");
    } finally {
      setCheckingEmail(false);
    }
  }

  function retryAccept() {
    terminalRef.current = null;
    setPhase("idle");
    setFailure(null);
    setAttempt((value) => value + 1);
  }

  if (tokenState === "preparing" || auth.status === "initializing") {
    return (
      <p role="status" className="text-sm text-muted">
        Checking this invitation…
      </p>
    );
  }

  if (tokenState === "malformed" || tokenState === "missing") {
    return (
      <StatusPanel
        title={tokenState === "malformed" ? "This invitation link is not valid." : "Open the invitation link from your email."}
        body="Invitation links stay in this tab only while you sign in. They are not saved in the browser."
        action={
          <Button asChild variant="secondary">
            <Link href="/dashboard" prefetch={false}>
              Back to home
            </Link>
          </Button>
        }
      />
    );
  }

  if (auth.status !== "authenticated" || !auth.user) {
    return (
      <p role="status" className="text-sm text-muted">
        Redirecting to sign in…
      </p>
    );
  }

  if (!auth.user.emailVerified) {
    return (
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Confirm your email</h1>
        <p className="mt-3 text-sm text-muted">
          Confirm your email before accepting this invitation. This tab keeps the invitation until you accept it or close
          the tab.
        </p>
        {verifyNote ? (
          <p role="status" className="mt-4 rounded-xl border border-border bg-card px-3 py-2 text-sm">
            {verifyNote}
          </p>
        ) : null}
        <div className="mt-5 flex flex-col gap-3">
          <Button type="button" disabled={checkingEmail} aria-busy={checkingEmail || undefined} onClick={() => void recheckEmail()}>
            {checkingEmail ? "Checking…" : "I've confirmed my email"}
          </Button>
          <Link href={RESEND_PATH} prefetch={false} className="text-sm font-semibold text-link underline decoration-brand/40 underline-offset-2">
            Resend verification email
          </Link>
        </div>
      </div>
    );
  }

  if (phase === "invalid") {
    return (
      <StatusPanel
        title="This invitation is invalid or has expired."
        body={failure ?? "Ask the room owner for a new invitation if you still need access."}
        action={
          <Button asChild variant="secondary">
            <Link href="/dashboard" prefetch={false}>
              Back to home
            </Link>
          </Button>
        }
      />
    );
  }

  if (phase === "retryable") {
    return (
      <StatusPanel
        title="The invitation could not be accepted"
        body={failure ?? "Something went wrong. Try again."}
        action={
          <Button type="button" onClick={retryAccept}>
            Retry
          </Button>
        }
      />
    );
  }

  return (
    <p role="status" className="text-sm text-muted">
      Accepting invitation…
    </p>
  );
}

function isRetryable(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return error.kind === "network" || error.kind === "timeout" || error.kind === "unconfigured" || error.kind === "server";
}
