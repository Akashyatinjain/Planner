"use client";

import { apiAction } from "@/lib/api-action";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, UserPlus, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { getAuthCallbackPath, withAuthCallback } from "@/lib/auth-callback";

const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Full name must be at least 2 characters"),
    email: z.string().email("Enter a valid email address"),
    password: z
      .string()
      .min(8, "At least 8 characters")
      .regex(/[A-Z]/, "Must contain an uppercase letter")
      .regex(/[0-9]/, "Must contain a number"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackPath = getAuthCallbackPath(searchParams.get("callbackUrl"));
  const loginHref = withAuthCallback("/login", callbackPath);
  const [registeredEmail, setRegisteredEmail] = useState(null);
  const [devToken, setDevToken] = useState(null);
  const [verificationEmailSent, setVerificationEmailSent] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values) {
    const result = await apiAction("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: values.name,
        email: values.email,
        password: values.password,
        callbackUrl: callbackPath || undefined,
      }),
    });
    if (!result) return;

    setRegisteredEmail(values.email);
    setVerificationEmailSent(Boolean(result.data.verificationEmailSent));
    if (result?.data?.devVerificationToken) {
      setDevToken(result.data.devVerificationToken);
    }
    toast.success("Account created.");
  }

  async function handleGoogleSignUp() {
    setOauthLoading(true);
    try {
      await signIn("google", { redirectTo: callbackPath || "/dashboard" });
    } catch {
      toast.error("Could not start Google sign-up. Check your connection and try again.");
    } finally {
      setOauthLoading(false);
    }
  }

  if (registeredEmail) {
    return (
      <div className="space-y-5 rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-primary dark:bg-emerald-950">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h1 className="font-display text-2xl font-bold">Verify your email</h1>
        <p className="text-sm text-muted-foreground">
          {verificationEmailSent
            ? `A verification link was sent to ${registeredEmail}.`
            : devToken
              ? "Use the development link below to verify your email."
              : "Your account was created. The verification email could not be sent."}
        </p>
        {devToken && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-left text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <p className="font-semibold">Local Dev Preview (Resend not configured):</p>
            <Link
              href={withAuthCallback(`/verify-email?token=${encodeURIComponent(devToken)}`, callbackPath)}
              className="mt-1 inline-block font-medium underline"
            >
              Click here to verify email directly
            </Link>
          </div>
        )}
        <div className="flex flex-col gap-2 pt-2">
          <Button onClick={() => router.push(loginHref)}>Continue to Sign In</Button>
          {!verificationEmailSent && !devToken && (
            <Button asChild variant="outline">
              <Link href={withAuthCallback("/verify-email", callbackPath)}>Request a verification link</Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Create your account</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Start planning smarter trips with AI itineraries and collaborative budgets.
        </p>
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full gap-2"
        onClick={handleGoogleSignUp}
        disabled={oauthLoading || isSubmitting}
      >
        Sign up with Google
      </Button>

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <Separator />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-background px-2 text-muted-foreground">Or register with email</span>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="name">Full Name</Label>
          <Input id="name" placeholder="Alex Rivera" {...register("name")} />
          {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email Address</Label>
          <Input id="email" type="email" placeholder="alex@example.com" {...register("email")} />
          {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" placeholder="Min 8 chars, 1 uppercase, 1 number" {...register("password")} />
          {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm Password</Label>
          <Input id="confirmPassword" type="password" placeholder="Re-enter password" {...register("confirmPassword")} />
          {errors.confirmPassword && (
            <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>
          )}
        </div>

        <Button type="submit" className="w-full gap-2" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
          Create Account
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href={loginHref} className="font-semibold text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="py-10 text-center text-sm text-muted-foreground">Loading...</div>}>
      <RegisterForm />
    </Suspense>
  );
}
