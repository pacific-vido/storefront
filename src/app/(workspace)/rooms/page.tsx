import type { Metadata } from "next";
import { RoomsListScreen } from "@/widgets/rooms-list";

export const metadata: Metadata = { title: "Rooms" };

export default function RoomsPage() {
  return <RoomsListScreen />;
}
