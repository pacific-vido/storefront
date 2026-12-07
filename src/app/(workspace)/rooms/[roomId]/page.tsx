import type { Metadata } from "next";
import { RoomDetailsScreen } from "@/widgets/room-details";

export const metadata: Metadata = { title: "Room" };

export default async function RoomDetailsPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  return <RoomDetailsScreen roomId={roomId} />;
}
