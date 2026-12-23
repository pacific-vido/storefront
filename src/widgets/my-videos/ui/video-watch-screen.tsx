"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { endLocalSession, getAuthSnapshot, subscribeAuth, useAuth } from "@/features/auth";
import { uploadMessage, videosApi, type Video } from "@/features/video-upload";
import { ApiError } from "@/shared";
import { Button, Skeleton, StatusPanel } from "@/shared/ui";
import { VideoPlayer } from "./video-player";

function activeAccount(userId: string) {
  const snapshot = getAuthSnapshot();
  return snapshot.status === "authenticated" && snapshot.user?.id === userId;
}

async function findPersonalVideo(videoId: string, signal: AbortSignal): Promise<Video | null> {
  let page = 1;
  for (;;) {
    const result = await videosApi.list(page, signal);
    const found = result.items.find((item) => item.videoId === videoId);
    if (found) return found;
    const lastPage = Math.max(1, result.pageInfo.totalPages);
    if (page >= lastPage || result.items.length === 0) return null;
    page += 1;
  }
}

export function VideoWatchScreen({ videoId }: { videoId: string }) {
  const auth = useAuth();
  if (auth.status !== "authenticated" || !auth.user) return null;
  return <WatchVideo key={`${auth.user.id}:${videoId}`} videoId={videoId} userId={auth.user.id} displayName={auth.user.displayName} />;
}

function WatchVideo({ videoId, userId, displayName }: { videoId: string; userId: string; displayName: string }) {
  const [video, setVideo] = useState<Video | null>(null);
  const [phase, setPhase] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const active = () => !controller.signal.aborted && activeAccount(userId);
    const unsubscribe = subscribeAuth(() => { if (!activeAccount(userId)) controller.abort(); });
    async function load() {
      try {
        const found = await findPersonalVideo(videoId, controller.signal);
        if (!active()) return;
        if (!found) {
          setVideo(null);
          setPhase("missing");
          setError(null);
          return;
        }
        setVideo(found);
        setPhase("ready");
        setError(null);
      } catch (caught) {
        if (!active()) return;
        if (caught instanceof ApiError && caught.kind === "unauthorized") endLocalSession("session-ended");
        else {
          setVideo(null);
          setPhase("error");
          setError(uploadMessage(caught));
        }
      }
    }
    void load();
    return () => { controller.abort(); unsubscribe(); };
  }, [reload, userId, videoId]);

  const playable = video?.processingStatus === "READY";

  return (
    <section className="min-w-0 space-y-6">
      <Link href="/videos" className="text-sm font-semibold text-link underline decoration-brand/40 underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2">
        Back to My Videos
      </Link>
      {phase === "loading" && (
        <div role="status" className="space-y-3">
          <p className="text-sm text-muted">Loading video…</p>
          <Skeleton className="aspect-video w-full" />
        </div>
      )}
      {phase === "error" && error && (
        <StatusPanel title="Video could not be loaded" body={error} action={<Button onClick={() => { setPhase("loading"); setReload((value) => value + 1); }}>Retry</Button>} />
      )}
      {phase === "missing" && (
        <StatusPanel title="Video not found or unavailable" body="This video is not in your library." action={<Button asChild variant="secondary"><Link href="/videos">Back to My Videos</Link></Button>} />
      )}
      {phase === "ready" && video && (
        <>
          {playable ? <VideoPlayer videoId={video.videoId} userId={userId} /> : (
            <StatusPanel
              title={video.processingStatus === "FAILED" ? "This video cannot be played" : "This video is not ready yet"}
              body={video.processingStatus === "FAILED" ? "Video processing or upload failed." : "Playback starts after processing finishes."}
            />
          )}
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold tracking-tight break-words sm:text-3xl">{video.title}</h1>
            <p className="text-sm text-muted">{displayName} · {new Date(video.createdAt).toLocaleDateString()} · {video.visibility === "PRIVATE" ? "Private" : video.visibility}</p>
            {video.description ? <p className="whitespace-pre-wrap break-words text-sm">{video.description}</p> : null}
          </div>
        </>
      )}
    </section>
  );
}
