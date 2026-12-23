"use client";

import { useEffect, useState } from "react";
import { Video, Upload } from "lucide-react";
import { endLocalSession, getAuthSnapshot, subscribeAuth, useAuth } from "@/features/auth";
import { uploadMessage, videosApi, type VideoPage } from "@/features/video-upload";
import { ApiError } from "@/shared";
import { Badge, Button, StatusPanel, Skeleton } from "@/shared/ui";
import { UploadVideoDialog } from "./upload-video-dialog";
import { VideoPlayerDialog } from "./video-player-dialog";

function activeAccount(userId: string) {
  const snapshot = getAuthSnapshot();
  return snapshot.status === "authenticated" && snapshot.user?.id === userId;
}

export function MyVideosScreen() {
  const auth = useAuth();
  if (auth.status !== "authenticated" || !auth.user) return null;
  return <PersonalVideos key={auth.user.id} userId={auth.user.id} />;
}

function PersonalVideos({ userId }: { userId: string }) {
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [list, setList] = useState<VideoPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [pollingStopped, setPollingStopped] = useState(false);
  const [watching, setWatching] = useState<{ videoId: string; title: string } | null>(null);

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
          <p className="mt-2 text-sm text-muted">Upload private videos and track their processing status.</p>
        </div>
        <Button onClick={() => setShowUpload(true)} disabled={showUpload} className="w-full sm:w-auto"><Upload className="size-4" aria-hidden /> Upload video</Button>
      </div>
      {showUpload && <UploadVideoDialog userId={userId} onChanged={() => reload(true)} onClose={() => setShowUpload(false)} />}
      {watching && <VideoPlayerDialog videoId={watching.videoId} title={watching.title} userId={userId} onClose={() => setWatching(null)} />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Your library</h2>
        <Button variant="secondary" onClick={() => reload()}>Refresh</Button>
      </div>
      {pollingStopped && <p className="text-sm text-muted" role="status">Automatic refresh paused. Refresh to check processing again.</p>}
      {error && <StatusPanel title="Videos could not be refreshed" body={error} action={<Button onClick={() => reload()}>Retry</Button>} />}
      {!list && !error && <div role="status" className="space-y-2"><p className="text-sm text-muted">Loading videos…</p><Skeleton className="h-24 w-full" /></div>}
      {list && list.items.length === 0 && !error && <StatusPanel title="No videos yet" body="Your uploaded videos will appear here." />}
      {list && list.items.length > 0 && <>
        <ul className="grid gap-3">
          {list.items.map((video) => <li key={video.videoId} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-start">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-secondary"><Video className="size-6" aria-hidden /></div>
            <div className="min-w-0 flex-1">
              <h3 className="break-words font-semibold">{video.title}</h3>
              {video.description && <p className="mt-1 break-words whitespace-pre-wrap text-sm text-muted">{video.description}</p>}
              <p className="mt-2 text-xs text-muted">{new Date(video.createdAt).toLocaleDateString()} · {video.visibility === "PRIVATE" ? "Private" : video.visibility}{video.byteSize !== null ? ` · ${(Number(video.byteSize) / 1024 ** 2).toFixed(2)} MiB` : ""}</p>
              {video.processingStatus === "FAILED" && <p className="mt-1 text-sm text-muted">Video processing or upload failed.</p>}
            </div>
            <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
              <Badge tone={video.processingStatus === "FAILED" ? "danger" : video.processingStatus === "READY" ? "brand" : "neutral"}>{video.processingStatus}</Badge>
              {video.processingStatus === "READY" && (
                <Button onClick={() => setWatching({ videoId: video.videoId, title: video.title })}>Watch</Button>
              )}
            </div>
          </li>)}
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
