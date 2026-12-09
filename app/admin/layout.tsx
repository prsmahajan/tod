import { AdminNav } from "@/components/admin/AdminNav";
import { AdminAuthWrapper } from "@/components/admin/AdminAuthWrapper";
import { AdminHeader } from "@/components/admin/AdminHeader";
import { CMSThemeProvider } from "@/components/admin/CMSThemeProvider";
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthWrapper>
      <CMSThemeProvider>
        <div className="font-body flex h-screen overflow-hidden cms-layout">
          <AdminNav />
          <div className="flex-1 flex flex-col overflow-hidden">
            <AdminHeader />
            <main className="flex-1 cms-main overflow-auto">
              <div className="p-6">{children}</div>
            </main>
          </div>
        </div>
      </CMSThemeProvider>
    </AdminAuthWrapper>
  );
}
