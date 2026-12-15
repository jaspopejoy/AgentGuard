import DashboardNavigation from "../../components/dashboard-navigation";

type DashboardLayoutProps = {
  children: React.ReactNode;
};

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  return (
    <div className="min-h-screen bg-[#0E0D0C] text-[#E8E4DF]">
      <DashboardNavigation />

      <div className="lg:pl-64">
        <main className="min-h-screen p-6 lg:p-10">{children}</main>
      </div>
    </div>
  );
}
