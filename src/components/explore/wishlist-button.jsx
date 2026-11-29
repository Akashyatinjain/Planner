"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Heart, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function WishlistButton({
  destinationId,
  initialSaved = false,
  variant = "outline",
  size = "default",
  iconOnly = false,
  className,
}) {
  const { data: session } = useSession();
  const router = useRouter();
  const [saved, setSaved] = useState(initialSaved);
  const [loading, setLoading] = useState(false);

  async function toggleWishlist(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (!session?.user) {
      toast.info("Sign in to save destinations to your wishlist.");
      router.push("/login");
      return;
    }

    if (destinationId?.startsWith("curated-")) {
      toast.info("Seed the database to persist curated destinations in your wishlist.");
      return;
    }

    setLoading(true);
    try {
      if (saved) {
        const res = await fetch(`/api/wishlist?destinationId=${encodeURIComponent(destinationId)}`, {
          method: "DELETE",
        });
        if (!res.ok) throw new Error("Could not remove from wishlist");
        setSaved(false);
        toast.success("Removed from wishlist");
      } else {
        const res = await fetch("/api/wishlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ destinationId }),
        });
        if (!res.ok) throw new Error("Could not save to wishlist");
        setSaved(true);
        toast.success("Added to your wishlist");
      }
    } catch (err) {
      toast.error(err.message || "Action failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={iconOnly ? "icon" : size}
      onClick={toggleWishlist}
      disabled={loading}
      aria-label={saved ? "Remove from wishlist" : "Add to wishlist"}
      className={cn(
        saved &&
          "border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-400",
        className
      )}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Heart className={cn("h-4 w-4", saved && "fill-current")} />
      )}
      {!iconOnly && <span>{saved ? "Saved in Wishlist" : "Add to Wishlist"}</span>}
    </Button>
  );
}
