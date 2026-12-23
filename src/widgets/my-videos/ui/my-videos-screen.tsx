"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Upload } from "lucide-react";
import { endLocalSession, getAuthSnapshot, subscribeAuth, useAuth } from "@/features/auth";
import { uploadMessage, videosApi, type VideoPage } from "@/features/video-upload";
import { ApiError } from "@/shared";
import { Button, StatusPanel, Skeleton } from "@/shared/ui";
import { VideoLibraryCard } from "./video-library-card";

function activeAccount(userId: string) {
  const snapshot = getAuthSnapshot();
  return snapshot.status === "authenticated" && snapshot.user?.id === userId;
}

export function MyVideosScreen() {
  const auth = useAuth();
  if (auth.status !== "authenticated" || !auth.user) return null;
  return <PersonalVideos key={auth.user.id} userId={auth.user.id} displayName={auth.user.displayName} />;
}

function PersonalVideos({ userId, displayName }: { userId: string; displayName: string }) {
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [list, setList] = useState<VideoPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pollingStopped, setPollingStopped] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const active = () => !controller.signal.aborted && activeAccount(userId);
    const unsubscribe = subscribeAuth(() => { if (!activeAccount(userId)) controller.abort(); });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let remaining = 30;
    async function load() {
      try {
        const result = await videosApi.list(page, controller.signal);
        if (!active()) return;
        const lastPage = Math.max(1, result.pageInfo.totalPages);
        if (page > lastPage) { setPage(lastPage); return; }
        setList(result);
        setError(null);
        if (result.items.some((item) => item.processingStatus === "PROCESSING" || item.processingStatus === "UPLOADING")) {
          if (remaining-- > 0) timer = setTimeout(() => void load(), 5000);
          else setPollingStopped(true);
        }
      } catch (e) {
        if (!active()) return;
        if (e instanceof ApiError && e.kind === "unauthorized") endLocalSession("session-ended");
        else setError(uploadMessage(e));
      }
    }
    void load();
    return () => { controller.abort(); clearTimeout(timer); unsubscribe(); };
  }, [page, refresh, userId]);

  function reload(first = false) {
    if (first) { setPage(1); setList(null); }
    setError(null);
    setPollingStopped(false);
    setRefresh((value) => value + 1);
  }
  function changePage(next: number) {
    setList(null); setError(null); setPollingStopped(false); setPage(next);
  }

  return (
    <section className="min-w-0 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">My Videos</h1>
          <p className="mt-2 text-sm text-muted">Upload private videos and watch them from your library.</p>
        </div>
        <Button asChild className="w-full sm:w-auto">
          <Link href="/videos/upload"><Upload className="size-4" aria-hidden /> Upload video</Link>
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Your library</h2>
        <Button variant="secondary" onClick={() => reload()}>Refresh</Button>
      </div>
      {pollingStopped && <p className="text-sm text-muted" role="status">Automatic refresh paused. Refresh to check processing again.</p>}
      {error && <StatusPanel title="Videos could not be refreshed" body={error} action={<Button onClick={() => reload()}>Retry</Button>} />}
      {!list && !error && <div role="status" className="space-y-2"><p className="text-sm text-muted">Loading videos…</p><Skeleton className="h-24 w-full" /></div>}
      {list && list.items.length === 0 && !error && <StatusPanel title="No videos yet" body="Your uploaded videos will appear here." />}
      {list && list.items.length > 0 && <>
        <ul className="grid gap-1">
          {list.items.map((video) => (
            <li key={video.videoId}>
              <VideoLibraryCard video={video} ownerName={displayName} />
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{list.pageInfo.total} videos</p>
          <div role="group" aria-label="Pagination" className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" disabled={page <= 1} onClick={() => changePage(page - 1)}>Previous</Button>
            <span className="text-sm">Page {page} of {list.pageInfo.totalPages}</span>
            <Button variant="secondary" disabled={page >= list.pageInfo.totalPages} onClick={() => changePage(page + 1)}>Next</Button>
          </div>
        </div>
      </>}
    </section>
  );
}
