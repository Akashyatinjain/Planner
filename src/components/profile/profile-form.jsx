"use client";

import { apiAction } from "@/lib/api-action";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Camera, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { TRAVEL_INTERESTS } from "@/lib/constants";
import { cn, getInitials } from "@/lib/utils";

export function ProfileForm({ initialUser }) {
  const router = useRouter();
  const { update } = useSession();

  const [name, setName] = useState(initialUser.name || "");
  const [bio, setBio] = useState(initialUser.bio || "");
  const [homeCity, setHomeCity] = useState(initialUser.homeCity || "");
  const [image, setImage] = useState(initialUser.image || "");
  const [interests, setInterests] = useState(initialUser.travelInterests || []);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  function toggleInterest(tag) {
    setInterests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "avatars");

      const result = await apiAction("/api/upload", {
        method: "POST",
        body: formData,
      });
      if (!result) return;
      setImage(result.data.url);
      toast.success("Avatar uploaded! Click Save Changes to update your profile.");
    } catch {
      toast.error("Failed to upload avatar.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await apiAction("/api/user/profile", {
        method: "PATCH",
        body: JSON.stringify({
          name,
          bio: bio || null,
          homeCity: homeCity || null,
          image: image || null,
          travelInterests: interests,
        }),
      });
      if (!result) return;
      try {
        await update({ name, image: image || null });
        toast.success("Profile updated!");
      } catch {
        toast.warning("Profile saved. Reload the page to update your session.");
      }
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Public Traveler Profile</CardTitle>
          <CardDescription>
            Customize how collaborators see you across shared trips and expense settlements.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <Avatar className="h-20 w-20 border border-border">
              <AvatarImage src={image || undefined} alt={name} />
              <AvatarFallback className="text-lg">{getInitials(name)}</AvatarFallback>
            </Avatar>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted">
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  Upload Photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleAvatarUpload}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
                {image && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setImage("")}
                  >
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                JPEG, PNG, or WebP up to 5 MB (stored via Cloudinary).
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="name">Full Name</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="homeCity">Home City</Label>
              <Input
                id="homeCity"
                placeholder="e.g. Bengaluru, India"
                value={homeCity}
                onChange={(e) => setHomeCity(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bio">Travel Bio</Label>
            <Textarea
              id="bio"
              rows={3}
              placeholder="Share your favorite travel pace, cuisine interests, or dream regions..."
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Travel Interests (used for Explore &amp; AI recommendations)</Label>
            <div className="flex flex-wrap gap-2">
              {TRAVEL_INTERESTS.map((tag) => {
                const selected = interests.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleInterest(tag)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving} className="gap-2">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Profile
        </Button>
      </div>
    </form>
  );
}
