"use client";

import { useEffect, useRef, useState } from "react";
import { endLocalSession, getAuthSnapshot, subscribeAuth } from "@/features/auth";
import { PlaybackSession, playbackMessage } from "@/features/video-playback";
import { ApiError } from "@/shared";
import { Button, Dialog } from "@/shared/ui";

export function VideoPlayerDialog({
  videoId,
  title,
  userId,
  onClose,
}: {
  videoId: string;
  title: string;
  userId: string;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<PlaybackSession | null>(null);
  const renewing = useRef(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [poster, setPoster] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const session = new PlaybackSession(videoId);
    sessionRef.current = session;
    const controller = new AbortController();
    const active = () => {
      const snapshot = getAuthSnapshot();
      return !controller.signal.aborted && snapshot.status === "authenticated" && snapshot.user?.id === userId;
    };
    const stop = () => {
      controller.abort();
      clearMedia(videoRef.current);
      session.clear();
      setSource(null);
      setPoster(null);
    };
    const unsubscribe = subscribeAuth(() => {
      if (!active()) stop();
    });

    async function load() {
      setStatus("loading");
      setError(null);
      try {
        const grant = await session.open(controller.signal);
        if (!active()) return;
        setSource(grant.renditionUrl);
        setPoster(grant.posterUrl);
        setStatus("ready");
      } catch (caught) {
        if (!active()) return;
        if (caught instanceof ApiError && caught.kind === "unauthorized") {
          endLocalSession("session-ended");
          return;
        }
        setStatus("error");
        setError(playbackMessage(caught));
      }
    }

    void load();
    return () => {
      stop();
      unsubscribe();
      sessionRef.current = null;
    };
  }, [videoId, userId, attempt]);

  async function renew(media: HTMLVideoElement) {
    const session = sessionRef.current;
    if (!session || renewing.current || !session.needsRenewal()) return;
    renewing.current = true;
    const time = media.currentTime;
    const paused = media.paused;
    const controller = new AbortController();
    try {
      const grant = await session.renew(controller.signal);
      const snapshot = getAuthSnapshot();
      if (snapshot.status !== "authenticated" || snapshot.user?.id !== userId) return;
      setSource(grant.renditionUrl);
      setPoster(grant.posterUrl);
      const restore = () => {
        media.currentTime = time;
        if (!paused) void media.play().catch(() => undefined);
        media.removeEventListener("loadedmetadata", restore);
      };
      media.addEventListener("loadedmetadata", restore);
    } catch (caught) {
      clearMedia(media);
      setSource(null);
      setPoster(null);
      setStatus("error");
      setError(playbackMessage(caught));
      session.clear();
    } finally {
      renewing.current = false;
    }
  }

  return (
    <Dialog open title={title} onClose={onClose} className="max-w-3xl">
      <div className="space-y-4">
        {status === "loading" && <p role="status" className="text-sm text-muted">Loading video…</p>}
        {status === "error" && error && (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-destructive">{error}</p>
            <Button onClick={() => setAttempt((value) => value + 1)}>Retry</Button>
          </div>
        )}
        {status === "ready" && source && (
          <video
            ref={videoRef}
            className="aspect-video w-full rounded-lg bg-black"
            controls
            playsInline
            preload="metadata"
            poster={poster ?? undefined}
            src={source}
            onTimeUpdate={(event) => {
              const media = event.currentTarget;
              if (sessionRef.current?.needsRenewal()) void renew(media);
            }}
            onError={(event) => {
              const media = event.currentTarget;
              if (sessionRef.current?.grant && sessionRef.current.needsRenewal()) {
                void renew(media);
                return;
              }
              setStatus("error");
              setError("This video could not be played. Try again.");
            }}
          >
            Your browser does not support video playback.
          </video>
        )}
      </div>
    </Dialog>
  );
}

function clearMedia(media: HTMLVideoElement | null) {
  if (!media) return;
  media.pause();
  media.removeAttribute("src");
  media.removeAttribute("poster");
  media.load();
}
