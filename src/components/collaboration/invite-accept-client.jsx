"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/api-client";
import { toast } from "sonner";
import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function InviteAcceptClient({ token, hashed, tripTitle, inviterName, role }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function respond(action) {
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage("");
    try {
      const encodedToken = encodeURIComponent(token);
      const endpoint = hashed
        ? `/api/v1/invitations/${encodedToken}/accept`
        : `/api/invitations/${encodedToken}/respond`;
      const { data } = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify({ action }),
      });

      if (action === "ACCEPT") {
        toast.success(`You joined "${tripTitle}"!`);
        router.push(`/trips/${data.tripId}/itinerary`);
      } else {
        toast.info("Invitation declined.");
        router.push("/dashboard");
      }
      router.refresh();
    } catch (error) {
      const message = error.message || "Could not process invitation.";
      setErrorMessage(error.requestId ? `${message} Reference ${error.requestId}` : message);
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
      {errorMessage && (
        <p role="alert" className="mx-6 mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {errorMessage}
        </p>
      )}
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
