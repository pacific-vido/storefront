"use client";

import { useEffect, useRef, useState } from "react";
import { Video, Upload } from "lucide-react";
import { endLocalSession, getAuthSnapshot, subscribeAuth, useAuth } from "@/features/auth";
import { isTerminal, UploadTask, uploadMessage, validateVideo, VIDEO_MIMES, videosApi, type Terminal, type UploadPhase, type VideoPage } from "@/features/video-upload";
import { ApiError } from "@/shared";
import { Badge, Button, Input, Label, Textarea, StatusPanel, Skeleton, notify } from "@/shared/ui";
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
      {showUpload && <UploadForm userId={userId} onChanged={() => reload(true)} onClose={() => setShowUpload(false)} />}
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

type Running = { controller: AbortController; promise: Promise<void> };
function UploadForm({ userId, onChanged, onClose }: { userId: string; onChanged: () => void; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [phase, setPhase] = useState<UploadPhase | "Paused" | "">("");
  const [bytes, setBytes] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [taskStarted, setTaskStarted] = useState(false);
  const task = useRef<UploadTask | null>(null);
  const running = useRef<Running | null>(null);
  const cancelling = useRef(false);
  const mounted = useRef(false);
  const [initialSize, setInitialSize] = useState(0);

  useEffect(() => {
    mounted.current = true;
    const stop = () => { running.current?.controller.abort(); task.current = null; };
    const unsubscribe = subscribeAuth(() => { if (!activeAccount(userId)) stop(); });
    return () => { mounted.current = false; stop(); unsubscribe(); };
  }, [userId]);

  const active = () => mounted.current && activeAccount(userId);
  const busy = phase !== "" && phase !== "Paused";
  const percent = initialSize ? Math.min(100, Math.floor(bytes / initialSize * 100)) : 0;

  function finish(result: Terminal | null, cancel: boolean) {
    if (!active()) return;
    onChanged();
    if (result && !isTerminal(result)) {
      setError("The server has not confirmed the final state. Check again before leaving.");
      setPhase("Paused");
      return;
    }
    if (!result || result.status === "ABORTED") notify("Upload cancelled.");
    else if (result.status === "COMPLETED") notify(cancel ? `Upload completed before cancellation. Video status: ${result.processingStatus}.` : `Upload completed. Video status: ${result.processingStatus}.`);
    else notify(`Upload session ${result.status.toLowerCase()}. Video status: ${result.processingStatus}.`, "alert");
    task.current = null;
    onClose();
  }
  function fail(e: unknown, controller: AbortController) {
    if (!active() || cancelling.current) return;
    if (e instanceof ApiError && e.kind === "unauthorized") { endLocalSession("session-ended"); return; }
    setPhase("Paused");
    setError(controller.signal.aborted ? "Upload paused. Resume to check confirmed parts." : uploadMessage(e));
    onChanged();
  }

  function start() {
    if (!active() || running.current || cancelling.current || !file) return;
    const validation = validateVideo(file, title, description);
    if (validation) { setError(validation); return; }
    if (!task.current) {
      task.current = new UploadTask(file, title, description);
      setInitialSize(file.size);
      setTaskStarted(true);
    }
    const current = task.current;
    const controller = new AbortController();
    setError(null); setPhase("Preparing");
    const promise = current.run(file, controller.signal, (next, transferred) => {
      if (active() && !controller.signal.aborted && !cancelling.current) { setPhase(next); setBytes(transferred); }
    }).then((result) => {
      if (!controller.signal.aborted && !cancelling.current) finish(result, false);
    }).catch((e) => fail(e, controller)).finally(() => {
      if (running.current?.controller === controller) running.current = null;
    });
    running.current = { controller, promise };
  }

  async function cancel() {
    if (!active() || cancelling.current) return;
    cancelling.current = true;
    setPhase("Cancelling"); setError(null);
    const previous = running.current;
    previous?.controller.abort();
    await previous?.promise;
    if (!active()) return;
    const current = task.current;
    const controller = new AbortController();
    const promise = (async () => {
      try {
        const result = current ? await current.cancel(controller.signal) : null;
        if (!controller.signal.aborted) finish(result, true);
      } catch (e) {
        if (!active() || controller.signal.aborted) return;
        if (e instanceof ApiError && e.kind === "unauthorized") { endLocalSession("session-ended"); return; }
        setPhase("Paused");
        setError("Cancellation not confirmed. " + uploadMessage(e));
        onChanged();
      } finally {
        cancelling.current = false;
        if (running.current?.controller === controller) running.current = null;
      }
    })();
    running.current = { controller, promise };
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const validation = validateVideo(file, title, description);
    if (validation) { setError(validation); return; }
    start();
  }

  return <form aria-label="Upload video" onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6">
    <h2 className="text-xl font-semibold">Upload video</h2>
    <p className="text-sm text-muted">MP4, MOV or WebM, up to 2 GiB. Your video is private by default. Keep this page open to resume an interrupted upload.</p>
    <div className="space-y-2">
      <Label htmlFor="video-file">{taskStarted ? "Original video file" : "Video file"}</Label>
      <Input id="video-file" type="file" accept={VIDEO_MIMES.join(",")} disabled={busy} className="focus-visible:ring-2 focus-visible:ring-ring" onChange={(event) => {
        const next = event.target.files?.[0] ?? null;
        setFile(next);
        if (next && !taskStarted && !title) setTitle(next.name.replace(/\.[^.]+$/, "").slice(0, 200));
      }} />
      {file && <p className="break-all text-xs text-muted">{file.name} · {(file.size / 1024 ** 2).toFixed(2)} MiB</p>}
    </div>
    <div className="space-y-2">
      <Label htmlFor="video-title">Title</Label>
      <Input id="video-title" value={title} maxLength={200} disabled={taskStarted} onChange={(event) => setTitle(event.target.value)} className="focus-visible:ring-2 focus-visible:ring-ring" />
    </div>
    <div className="space-y-2">
      <Label htmlFor="video-description">Description (optional)</Label>
      <Textarea id="video-description" value={description} maxLength={5000} disabled={taskStarted} onChange={(event) => setDescription(event.target.value)} className="focus-visible:ring-2 focus-visible:ring-ring" />
    </div>
    {phase && <div className="space-y-2">
      <p role="status" className="text-sm font-medium">{phase}{phase === "Uploading" || phase === "Completing" || phase === "Paused" ? ` · ${percent}% transferred` : "…"}</p>
      <progress aria-label="Video transfer progress" max={100} value={percent} className="h-3 w-full accent-primary" />
      {phase === "Completing" && <p className="text-xs text-muted">Transfer finished. Waiting for the server to confirm the upload.</p>}
    </div>}
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={busy}>{taskStarted ? "Resume / check upload" : "Start upload"}</Button>
      {busy && phase !== "Cancelling" && <Button variant="secondary" onClick={() => running.current?.controller.abort()}>Pause</Button>}
      <Button variant="secondary" disabled={phase === "Cancelling"} onClick={() => { if (taskStarted) void cancel(); else onClose(); }}>{taskStarted ? "Cancel upload" : "Close"}</Button>
    </div>
  </form>;
}
