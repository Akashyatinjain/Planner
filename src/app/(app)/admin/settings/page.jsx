import { prisma } from "@/lib/db";
import { AdminSettingsClient } from "@/components/admin/admin-settings-client";

export const metadata = {
  title: "Admin — Settings",
};

export default async function AdminSettingsPage() {
  const rows = await prisma.systemSetting.findMany();
  const initialSettings = {};
  for (const r of rows) initialSettings[r.key] = r.value;

  return <AdminSettingsClient initialSettings={initialSettings} />;
}
