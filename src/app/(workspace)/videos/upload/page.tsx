import type { Metadata } from "next";
import { UploadVideoScreen } from "@/widgets/my-videos";

export const metadata: Metadata = { title: "Upload video" };
export default function UploadVideoPage() { return <UploadVideoScreen />; }
