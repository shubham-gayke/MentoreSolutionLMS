import { Suspense } from "react";
import AdminDashboardClient from "@/components/AdminDashboardClient";
import SiteHeader from "@/components/SiteHeader";
import { getAdminSession, isUsingDefaultAdminPassword } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/mongodb";

async function AdminContent() {
  const session = await getAdminSession();
  const dbConfigured = isDatabaseConfigured();
  const usingDefaultPassword = session ? isUsingDefaultAdminPassword() : false;

  return (
    <AdminDashboardClient
      initialAuthenticated={Boolean(session)}
      initialDbConfigured={dbConfigured}
      initialUsingDefaultPassword={usingDefaultPassword}
    />
  );
}

export default function AdminPage() {
  return (
    <div className="min-h-dvh flex flex-col bg-gradient-to-b from-[#fcfbf6] via-[#fefdf9] to-[#f1f6fa]">
      <SiteHeader />
      <Suspense
        fallback={
          <div className="flex-1 flex items-center justify-center p-12 text-sm text-slate-500">
            Loading Admin Console…
          </div>
        }
      >
        <AdminContent />
      </Suspense>
    </div>
  );
}
