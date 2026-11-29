import { redirect } from "next/navigation";

export default function LegacyAdminReportsRedirect() {
  redirect("/admin/analytics");
}
