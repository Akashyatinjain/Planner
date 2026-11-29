import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { DocumentsClient } from "@/components/documents/documents-client";

export const metadata = {
  title: "Trip Documents",
};

export default async function TripDocumentsPage({ params }) {
  const user = await getCurrentUser();
  const { tripId } = await params;

  const trip = await prisma.trip.findUnique({
    where: { id: tripId },
    include: {
      members: { where: { userId: user.id }, select: { role: true } },
      documents: {
        orderBy: { createdAt: "desc" },
        include: { uploadedBy: { select: { id: true, name: true } } },
      },
    },
  });

  if (!trip) notFound();

  const role =
    trip.ownerId === user.id ? "OWNER" : trip.members[0]?.role || "VIEWER";
  const canEdit = role === "OWNER" || role === "EDITOR";

  return (
    <DocumentsClient
      tripId={trip.id}
      initialDocuments={trip.documents}
      canEdit={canEdit}
    />
  );
}
