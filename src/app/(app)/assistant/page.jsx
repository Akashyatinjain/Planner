import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AssistantClient } from "@/components/assistant/assistant-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "AI Travel Assistant",
};

export default async function AssistantPage({ searchParams }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const sp = await searchParams;

  const trips = await prisma.trip.findMany({
    where: {
      OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }],
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      destinationName: true,
      currency: true,
    },
  });

  const initialTripId = sp?.tripId || trips[0]?.id || "";
  const initialMessages = initialTripId
    ? await prisma.chatMessage.findMany({
        where: { userId: user.id, tripId: initialTripId },
        orderBy: { createdAt: "asc" },
        take: 100,
      })
    : [];

  return (
    <AssistantClient
      trips={trips}
      initialTripId={initialTripId}
      initialMessages={initialMessages}
    />
  );
}
