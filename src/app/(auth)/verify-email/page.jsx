"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { getAuthCallbackPath, withAuthCallback } from "@/lib/auth-callback";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const callbackPath = getAuthCallbackPath(searchParams.get("callbackUrl"));
  const [status, setStatus] = useState(token ? "verifying" : "idle");
  const [message, setMessage] = useState("");
  const [resendEmail, setResendEmail] = useState("");
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;

    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (res.ok) {
          setStatus("success");
          setMessage(data?.data?.message || "Email verified!");
        } else {
          setStatus("error");
          setMessage(data?.error || "Verification link is invalid or expired.");
        }
      })
      .catch(() => {
        if (active) {
          setStatus("error");
          setMessage("Network error while verifying email.");
        }
      });

    return () => {
      active = false;
    };
  }, [token]);

  async function handleResend(e) {
    e.preventDefault();
    if (!resendEmail) return;
    setResending(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resend: true, email: resendEmail }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data?.data?.message || "Verification email sent.");
      } else {
        toast.error(data?.error || "Failed to resend.");
      }
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="space-y-6 rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
      {status === "verifying" && (
        <>
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" />
          <h1 className="font-display text-xl font-bold">Verifying your email...</h1>
        </>
      )}

      {status === "success" && (
        <>
          <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
          <h1 className="font-display text-2xl font-bold">Email Verified</h1>
          <p className="text-sm text-muted-foreground">{message}</p>
          <Button asChild className="w-full">
            <Link href={withAuthCallback("/login", callbackPath)}>Sign In to Your Account</Link>
          </Button>
        </>
      )}

      {(status === "error" || status === "idle") && (
        <>
          <XCircle className="mx-auto h-12 w-12 text-amber-500" />
          <h1 className="font-display text-xl font-bold">
            {status === "error" ? "Verification Failed" : "Email Verification"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {message || "Enter your email below if you need a fresh verification link."}
          </p>
          <form onSubmit={handleResend} className="space-y-3 pt-2 text-left">
            <Input
              type="email"
              placeholder="you@example.com"
              value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)}
              required
            />
            <Button type="submit" className="w-full" disabled={resending}>
              {resending ? "Sending..." : "Resend Verification Link"}
            </Button>
          </form>
        </>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="py-10 text-center text-sm text-muted-foreground">Loading...</div>}>
      <VerifyEmailContent />
    </Suspense>
  );
}
