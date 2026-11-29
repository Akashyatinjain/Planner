import { redirect } from "next/navigation";

export default function LegacyAdminApiUsageRedirect() {
  redirect("/admin/analytics");
}
