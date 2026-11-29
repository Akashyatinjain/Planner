import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ProfileForm } from "@/components/profile/profile-form";
import { Badge } from "@/components/ui/badge";

export const metadata = {
  title: "Profile",
};

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Profile</h1>
          <p className="text-sm text-muted-foreground">
            Manage your public identity and travel interests.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={user.emailVerified ? "success" : "accent"}>
            {user.emailVerified ? "Email Verified" : "Email Unverified"}
          </Badge>
          <Badge variant="outline">{user.role}</Badge>
        </div>
      </div>

      <ProfileForm
        initialUser={{
          ...user,
          defaultBudget: user.defaultBudget ? Number(user.defaultBudget) : null,
        }}
      />
    </div>
  );
}
