import type { Metadata } from "next";
import { VideoWatchScreen } from "@/widgets/my-videos";

export const metadata: Metadata = { title: "Video" };

export default async function VideoWatchPage({ params }: { params: Promise<{ videoId: string }> }) {
  const { videoId } = await params;
  return <VideoWatchScreen videoId={videoId} />;
}
