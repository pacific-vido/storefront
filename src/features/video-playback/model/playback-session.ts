import { ApiError } from "@/shared";
import { requestPlayback, type PlaybackGrant } from "../api/playback-api";

export const PLAYBACK_RENEW_BEFORE_MS = 30_000;
export const PLAYBACK_MAX_RENEWALS = 3;

export type PlaybackApi = (videoId: string, signal: AbortSignal) => Promise<PlaybackGrant>;

export class PlaybackSession {
  grant: PlaybackGrant | null = null;
  private renewals = 0;
  private inflight: Promise<PlaybackGrant> | null = null;

  constructor(
    readonly videoId: string,
    private readonly api: PlaybackApi = requestPlayback,
  ) {}

  async open(signal: AbortSignal): Promise<PlaybackGrant> {
    this.renewals = 0;
    return this.load(signal);
  }

  needsRenewal(now = Date.now()): boolean {
    if (!this.grant) return false;
    return Date.parse(this.grant.expiresAt) - now <= PLAYBACK_RENEW_BEFORE_MS;
  }

  async renew(signal: AbortSignal): Promise<PlaybackGrant> {
    if (this.renewals >= PLAYBACK_MAX_RENEWALS) {
      throw new ApiError("server", 503, null, "STORAGE_UNAVAILABLE");
    }
    this.renewals += 1;
    return this.load(signal);
  }

  clear(): void {
    this.grant = null;
    this.inflight = null;
    this.renewals = 0;
  }

  private async load(signal: AbortSignal): Promise<PlaybackGrant> {
    if (this.inflight) return this.inflight;
    const pending = this.api(this.videoId, signal).then((grant) => {
      this.grant = grant;
      return grant;
    }).finally(() => {
      if (this.inflight === pending) this.inflight = null;
    });
    this.inflight = pending;
    return pending;
  }
}
