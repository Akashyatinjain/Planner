import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { SettingsClient } from "@/components/settings/settings-client";

export const metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure travel preferences, notifications, security, and personal data exports.
        </p>
      </div>

      <SettingsClient
        initialUser={{
          ...user,
          defaultBudget: user.defaultBudget ? Number(user.defaultBudget) : null,
        }}
      />
    </div>
  );
}
