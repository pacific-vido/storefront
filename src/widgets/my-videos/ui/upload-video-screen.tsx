"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileVideo, Upload } from "lucide-react";
import { endLocalSession, getAuthSnapshot, subscribeAuth, useAuth } from "@/features/auth";
import { isTerminal, UploadTask, uploadMessage, validateVideo, VIDEO_MIMES, type Terminal, type UploadPhase } from "@/features/video-upload";
import { ApiError } from "@/shared";
import { Button, Input, Label, Textarea, notify } from "@/shared/ui";

function activeAccount(userId: string) {
  const snapshot = getAuthSnapshot();
  return snapshot.status === "authenticated" && snapshot.user?.id === userId;
}

function formatSize(bytes: number) {
  return `${(bytes / 1024 ** 2).toFixed(2)} MiB`;
}

type Running = { controller: AbortController; promise: Promise<void> };

export function UploadVideoScreen() {
  const auth = useAuth();
  if (auth.status !== "authenticated" || !auth.user) return null;
  return <UploadVideoForm key={auth.user.id} userId={auth.user.id} />;
}

function UploadVideoForm({ userId }: { userId: string }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [phase, setPhase] = useState<UploadPhase | "Paused" | "">("");
  const [bytes, setBytes] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [taskStarted, setTaskStarted] = useState(false);
  const [dragOver, setDragOver] = useState(false);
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
  const locked = busy || taskStarted;

  function applyFile(next: File | null) {
    setFile(next);
    if (next && !taskStarted && !title) setTitle(next.name.replace(/\.[^.]+$/, "").slice(0, 200));
  }

  function leave() {
    router.push("/videos");
  }

  function finish(result: Terminal | null, cancel: boolean) {
    if (!active()) return;
    if (result && !isTerminal(result)) {
      setError("The server has not confirmed the final state. Check again before leaving.");
      setPhase("Paused");
      return;
    }
    if (!result || result.status === "ABORTED") notify("Upload cancelled.");
    else if (result.status === "COMPLETED") notify(cancel ? `Upload completed before cancellation. Video status: ${result.processingStatus}.` : `Upload completed. Video status: ${result.processingStatus}.`);
    else notify(`Upload session ${result.status.toLowerCase()}. Video status: ${result.processingStatus}.`, "alert");
    task.current = null;
    leave();
  }

  function fail(e: unknown, controller: AbortController) {
    if (!active() || cancelling.current) return;
    if (e instanceof ApiError && e.kind === "unauthorized") { endLocalSession("session-ended"); return; }
    setPhase("Paused");
    setError(controller.signal.aborted ? "Upload paused. Resume to check confirmed parts." : uploadMessage(e));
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

  return (
    <section className="min-w-0 space-y-6">
      <div>
        {busy ? (
          <p className="text-sm text-muted">Keep this page open until the upload finishes or you cancel it.</p>
        ) : (
          <Link href="/videos" className="text-sm font-semibold text-link underline decoration-brand/40 underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2">
            Back to My Videos
          </Link>
        )}
        <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Upload video</h1>
        <p className="mt-2 text-sm text-muted">Add a private video, then set the title and description. MP4, MOV or WebM, up to 2 GiB. Keep this page open to resume an interrupted upload.</p>
      </div>
      <form aria-label="Upload video" onSubmit={submit} className="max-w-2xl space-y-4">
        <div className="space-y-2">
          <Label htmlFor="video-file">{taskStarted ? "Original video file" : "Video file"}</Label>
          <div
            className={
              locked
                ? "relative flex min-h-36 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-input bg-background px-4 py-6 text-center opacity-60"
                : dragOver
                  ? "relative flex min-h-36 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-primary bg-brand-soft px-4 py-6 text-center transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring"
                  : "relative flex min-h-36 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-input bg-background px-4 py-6 text-center transition-colors hover:bg-secondary focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring"
            }
            onDragEnter={(event) => { event.preventDefault(); if (!locked) setDragOver(true); }}
            onDragOver={(event) => { event.preventDefault(); if (!locked) setDragOver(true); }}
            onDragLeave={(event) => { event.preventDefault(); setDragOver(false); }}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              if (locked) return;
              applyFile(event.dataTransfer.files?.[0] ?? null);
            }}
          >
            <input
              id="video-file"
              type="file"
              accept={VIDEO_MIMES.join(",")}
              disabled={locked}
              className="absolute inset-0 z-10 cursor-pointer opacity-0 disabled:cursor-default"
              onChange={(event) => applyFile(event.target.files?.[0] ?? null)}
            />
            <span className="pointer-events-none flex size-11 items-center justify-center rounded-full bg-secondary text-foreground">
              {file ? <FileVideo className="size-5" aria-hidden /> : <Upload className="size-5" aria-hidden />}
            </span>
            {file ? (
              <>
                <p className="pointer-events-none max-w-full break-all text-sm font-medium">{file.name}</p>
                <p className="pointer-events-none text-xs text-muted">{formatSize(file.size)}</p>
                {!taskStarted && <p className="pointer-events-none text-xs text-muted">Click or drop another file to replace it.</p>}
              </>
            ) : (
              <>
                <p className="pointer-events-none text-sm font-medium">Choose a video or drop it here</p>
                <p className="pointer-events-none text-xs text-muted">MP4, MOV or WebM, up to 2 GiB</p>
              </>
            )}
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="video-title">Title</Label>
          <Input id="video-title" value={title} maxLength={200} disabled={taskStarted} onChange={(event) => setTitle(event.target.value)} />
          <p className="text-xs text-muted">{title.trim().length}/200</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="video-description">Description (optional)</Label>
          <Textarea id="video-description" value={description} maxLength={5000} rows={4} disabled={taskStarted} onChange={(event) => setDescription(event.target.value)} />
          <p className="text-xs text-muted">{description.length}/5000</p>
        </div>
        {phase && (
          <div className="space-y-2">
            <p role="status" className="text-sm font-medium">{phase}{phase === "Uploading" || phase === "Completing" || phase === "Paused" ? ` · ${percent}% transferred` : "…"}</p>
            <div
              role="progressbar"
              aria-label="Video transfer progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-2 w-full overflow-hidden rounded-full bg-secondary"
            >
              <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
            </div>
            {phase === "Completing" && <p className="text-xs text-muted">Transfer finished. Waiting for the server to confirm the upload.</p>}
          </div>
        )}
        {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" disabled={phase === "Cancelling"} onClick={() => { if (taskStarted) void cancel(); else leave(); }}>
            {taskStarted ? "Cancel upload" : "Cancel"}
          </Button>
          {busy && phase !== "Cancelling" && <Button variant="secondary" onClick={() => running.current?.controller.abort()}>Pause</Button>}
          <Button type="submit" disabled={busy}>{taskStarted ? "Resume / check upload" : "Start upload"}</Button>
        </div>
      </form>
    </section>
  );
}
