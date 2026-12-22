import type { Metadata } from "next";
import { MyVideosScreen } from "@/widgets/my-videos";

export const metadata: Metadata = { title: "My Videos" };
export default function VideosPage() { return <MyVideosScreen />; }
