"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function InviteAcceptClient({ token, hashed, tripTitle, inviterName, role }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  async function respond(action) {
    setSubmitting(true);
    try {
      const encodedToken = encodeURIComponent(token);
      const endpoint = hashed
        ? `/api/v1/invitations/${encodedToken}/accept`
        : `/api/invitations/${encodedToken}/respond`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        const message = typeof json.error === "string" ? json.error : json.error?.message;
        toast.error(message || "Could not process invitation.");
        return;
      }

      if (action === "ACCEPT") {
        toast.success(`You joined "${tripTitle}"!`);
        router.push(`/trips/${json.data.tripId}/itinerary`);
      } else {
        toast.info("Invitation declined.");
        router.push("/dashboard");
      }
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">Trip Collaboration Invite</CardTitle>
        <CardDescription>
          <strong>{inviterName}</strong> invited you to collaborate on{" "}
          <strong>{tripTitle}</strong> as a <strong>{role}</strong>.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex gap-3">
        <Button
          onClick={() => respond("ACCEPT")}
          disabled={submitting}
          className="flex-1 gap-1.5"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Accept Invite
        </Button>
        <Button
          variant="outline"
          onClick={() => respond("DECLINE")}
          disabled={submitting}
          className="flex-1 gap-1.5"
        >
          <X className="h-4 w-4" />
          Decline
        </Button>
      </CardContent>
    </Card>
  );
}
