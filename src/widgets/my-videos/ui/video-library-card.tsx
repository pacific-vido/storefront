"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { initialsFor } from "@/entities/user";
import type { Video as LibraryVideo } from "@/features/video-upload";
import { DropdownMenu, DropdownMenuItem, PlayIcon } from "@/shared/ui";

const THUMBNAIL_PLACEHOLDER = "/videos/thumbnail-placeholder.svg";

export function videoWatchPath(videoId: string) {
  return `/videos/${encodeURIComponent(videoId)}`;
}

export function VideoLibraryCard({
  video,
  ownerName,
}: {
  video: LibraryVideo;
  ownerName: string;
}) {
  const router = useRouter();
  const ready = video.processingStatus === "READY";
  const href = videoWatchPath(video.videoId);

  function openIfReady() {
    if (ready) router.push(href);
  }

  return (
    <article
      className={`group relative flex min-w-0 flex-col gap-3 rounded-xl p-2 transition-colors hover:bg-secondary sm:flex-row sm:items-start${ready ? " cursor-pointer" : ""}`}
      onClick={(event) => {
        const target = event.target;
        if (!(target instanceof Element) || target.closest("a, button, [role='menu']")) return;
        openIfReady();
      }}
    >
      <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-secondary sm:w-56">
        {ready ? (
          <Link href={href} className="block size-full" aria-label={`Watch ${video.title}`}>
            <img src={THUMBNAIL_PLACEHOLDER} alt="" className="size-full object-cover" />
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/35">
              <PlayIcon className="scale-90 opacity-0 transition-opacity group-hover:opacity-100" />
            </span>
          </Link>
        ) : (
          <>
            <img src={THUMBNAIL_PLACEHOLDER} alt="" className="size-full object-cover" />
            <span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">
              {video.processingStatus === "FAILED" ? "Failed" : "Processing"}
            </span>
          </>
        )}
      </div>
      <div className="flex min-w-0 flex-1 items-start gap-3 px-1 sm:px-0">
        <span
          aria-hidden="true"
          className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-extrabold tracking-tight text-brand"
        >
          {initialsFor(ownerName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-muted">{ownerName}</p>
          {ready ? (
            <h3 className="mt-0.5">
              <Link
                href={href}
                className="line-clamp-2 break-words rounded-sm text-left text-base font-semibold leading-snug focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                {video.title}
              </Link>
            </h3>
          ) : (
            <h3 className="mt-0.5 line-clamp-2 break-words text-base font-semibold leading-snug">{video.title}</h3>
          )}
          <p className="mt-1 text-xs text-muted">
            {new Date(video.createdAt).toLocaleDateString()} · {video.visibility === "PRIVATE" ? "Private" : video.visibility}
          </p>
          {video.processingStatus === "FAILED" ? (
            <p className="mt-1 text-sm text-muted">Video processing or upload failed.</p>
          ) : null}
        </div>
        <div
          className="relative z-10 shrink-0"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <DropdownMenu label={`Actions for ${video.title}`}>
            {ready ? <DropdownMenuItem onSelect={() => router.push(href)}>Watch</DropdownMenuItem> : null}
            {!ready ? (
              <p className="px-3 py-2 text-sm text-muted">
                {video.processingStatus === "FAILED" ? "This video cannot be played." : "Available after processing."}
              </p>
            ) : null}
          </DropdownMenu>
        </div>
      </div>
    </article>
  );
}
