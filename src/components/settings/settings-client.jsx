"use client";

import { apiAction } from "@/lib/api-action";
import { useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { toast } from "sonner";
import { Download, KeyRound, Loader2, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ACCOMMODATION_OPTIONS,
  CURRENCIES,
  DIETARY_PREFERENCES,
  TRANSPORT_MODES,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

export function SettingsClient({ initialUser, hasPassword }) {
  const { update } = useSession();
  const [preferredCurrency, setPreferredCurrency] = useState(initialUser.preferredCurrency || "INR");
  const [preferredLanguage, setPreferredLanguage] = useState(initialUser.preferredLanguage || "en");
  const [defaultBudget, setDefaultBudget] = useState(
    initialUser.defaultBudget ? String(initialUser.defaultBudget) : ""
  );
  const [preferredTransport, setPreferredTransport] = useState(
    initialUser.preferredTransport || []
  );
  const [dietaryPreferences, setDietaryPreferences] = useState(
    initialUser.dietaryPreferences || []
  );
  const [accommodationPrefs, setAccommodationPrefs] = useState(
    initialUser.accommodationPrefs || []
  );
  const [notificationPrefs, setNotificationPrefs] = useState(
    initialUser.notificationPrefs || {
      emailInvitations: true,
      emailItineraryUpdates: true,
      emailBudgetWarnings: true,
      inAppAll: true,
    }
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Delete confirmation
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  function toggleArrayItem(setter, value) {
    setter((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]));
  }

  async function savePreferences(e) {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const result = await apiAction("/api/user/profile", {
        method: "PATCH",
        body: JSON.stringify({
          preferredCurrency,
          preferredLanguage,
          defaultBudget: defaultBudget ? Number(defaultBudget) : null,
          preferredTransport,
          dietaryPreferences,
          accommodationPrefs,
          notificationPrefs,
        }),
      });
      if (!result) return;
      try {
        await update({ preferredCurrency });
        toast.success("Preferences updated.");
      } catch {
        toast.warning("Preferences saved. Reload the page to update your session.");
      }
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setSavingPassword(true);
    try {
      const result = await apiAction("/api/user/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!result) return;
      setCurrentPassword("");
      setNewPassword("");
      toast.success("Password updated. Sign in with your new password.");
      try {
        await signOut({ redirectTo: "/login" });
      } catch {
        window.location.assign("/login");
      }
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleDeleteAccount() {
    if (deleteConfirm.trim().toLowerCase() !== initialUser.email.toLowerCase()) {
      toast.error("Enter the email address for this account.");
      return;
    }
    if (hasPassword && !deletePassword) {
      toast.error("Enter your current password to delete your account.");
      return;
    }
    setDeleting(true);
    try {
      const result = await apiAction("/api/user/profile", {
        method: "DELETE",
        body: JSON.stringify({
          confirmEmail: deleteConfirm.trim(),
          currentPassword: hasPassword ? deletePassword : undefined,
        }),
      });
      if (!result) return;
      toast.success("Your account has been deleted.");
      try {
        await signOut({ redirectTo: "/" });
      } catch {
        window.location.assign("/");
      }
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Travel & Notification Preferences */}
      <form onSubmit={savePreferences} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Travel Defaults</CardTitle>
            <CardDescription>
              Pre-populate new trips and destination recommendations with your preferred defaults.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Preferred Currency</Label>
                <Select value={preferredCurrency} onValueChange={setPreferredCurrency}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code} ({c.symbol}) — {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Preferred Language</Label>
                <Select value={preferredLanguage} onValueChange={setPreferredLanguage}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="hi">Hindi</SelectItem>
                    <SelectItem value="es">Spanish</SelectItem>
                    <SelectItem value="fr">French</SelectItem>
                    <SelectItem value="ja">Japanese</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="defaultBudget">Default Trip Budget ({preferredCurrency})</Label>
                <Input
                  id="defaultBudget"
                  type="number"
                  min="0"
                  placeholder="30000"
                  value={defaultBudget}
                  onChange={(e) => setDefaultBudget(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Preferred Transportation</Label>
              <div className="flex flex-wrap gap-2">
                {TRANSPORT_MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => toggleArrayItem(setPreferredTransport, m.value)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      preferredTransport.includes(m.value)
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Accommodation Preferences</Label>
              <div className="flex flex-wrap gap-2">
                {ACCOMMODATION_OPTIONS.map((a) => (
                  <button
                    key={a.value}
                    type="button"
                    onClick={() => toggleArrayItem(setAccommodationPrefs, a.value)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      accommodationPrefs.includes(a.value)
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Dietary Preferences</Label>
              <div className="flex flex-wrap gap-2">
                {DIETARY_PREFERENCES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleArrayItem(setDietaryPreferences, d)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      dietaryPreferences.includes(d)
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notification Preferences</CardTitle>
            <CardDescription>Control email alerts and in-app activity updates.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              {
                key: "emailInvitations",
                label: "Trip invitations by email",
                desc: "Receive emails when someone invites you to collaborate.",
              },
              {
                key: "emailItineraryUpdates",
                label: "Itinerary change emails",
                desc: "Notify when editors modify shared days or routes.",
              },
              {
                key: "emailBudgetWarnings",
                label: "Budget threshold warnings",
                desc: "Alert when trip spending approaches your configured budget.",
              },
              {
                key: "inAppAll",
                label: "In-app notification badge",
                desc: "Show live notifications inside the dashboard header.",
              },
            ].map((item) => (
              <div key={item.key} className="flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium">{item.label}</div>
                  <div className="text-xs text-muted-foreground">{item.desc}</div>
                </div>
                <Switch
                  checked={Boolean(notificationPrefs[item.key])}
                  onCheckedChange={(checked) =>
                    setNotificationPrefs((prev) => ({ ...prev, [item.key]: checked }))
                  }
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={savingPrefs} className="gap-2">
            {savingPrefs ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save All Preferences
          </Button>
        </div>
      </form>

      {/* Change Password */}
      <Card>
        <CardHeader>
          <CardTitle>Security &amp; Password</CardTitle>
          <CardDescription>Update your account password.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="grid gap-4 sm:grid-cols-3 sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="currentPassword">Current Password</Label>
              <Input
                id="currentPassword"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Required if set"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="newPassword">New Password</Label>
              <Input
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, 1 upper, 1 number"
                required
              />
            </div>
            <Button type="submit" disabled={savingPassword} className="gap-2">
              {savingPassword ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <KeyRound className="h-4 w-4" />
              )}
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Data Export & Delete Account */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Export Personal Data</CardTitle>
            <CardDescription>
              Download a JSON archive of your profile, trips, expenses, wishlist, and comments.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" className="gap-2">
              <a href="/api/user/export" download>
                <Download className="h-4 w-4" />
                Download Personal Data (.json)
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card className="border-red-200 dark:border-red-900/60">
          <CardHeader>
            <CardTitle className="text-destructive">Danger Zone</CardTitle>
            <CardDescription>
              Delete your account and remove your profile information. Trips you created remain in the app.
              Enter your account email to confirm.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
              type="email"
              aria-label="Confirm account email"
              autoComplete="email"
              placeholder="Enter your account email"
            />
            {hasPassword && (
              <Input
                type="password"
                aria-label="Current password for account deletion"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Current password"
              />
            )}
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteAccount}
              disabled={deleting}
              className="w-full shrink-0 gap-1.5 sm:w-auto"
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Delete
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
