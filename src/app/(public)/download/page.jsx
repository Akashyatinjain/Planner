import { DownloadAppClient } from "@/components/pwa/download-app-client";

export const metadata = {
  title: "Download & Install App",
  description:
    "Install TripCraft AI as a standalone mobile or desktop app on Android, iOS, Windows, and macOS with offline travel diary caching.",
};

export default function DownloadPage() {
  return (
    <div className="container py-8 sm:py-12">
      <DownloadAppClient />
    </div>
  );
}
