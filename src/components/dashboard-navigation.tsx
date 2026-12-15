"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import ActiveOrganization from "@/components/active-organization";

type DashboardNavigationProps = {
  organizationId?: string;
  organizationName?: string;
};

// Listen for organization changes in this tab and other browser tabs.
function subscribeToOrganization(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("agentguard-organization-change", callback);

  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("agentguard-organization-change", callback);
  };
}

// Retrieve the last active organization from browser storage.
function getStoredOrganization() {
  return localStorage.getItem("agentguard-active-organization");
}

function getServerOrganization() {
  return null;
}

export default function DashboardNavigation({
  organizationId,
  organizationName,
}: DashboardNavigationProps) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  const storedOrganizationId = useSyncExternalStore(
    subscribeToOrganization,
    getStoredOrganization,
    getServerOrganization,
  );

  // Save the current organization as the user's last active organization.
  useEffect(() => {
    if (!organizationId) return;

    localStorage.setItem("agentguard-active-organization", organizationId);
    window.dispatchEvent(new Event("agentguard-organization-change"));
  }, [organizationId]);

  const activeOrganizationId = organizationId ?? storedOrganizationId;

  const navigationLinks = activeOrganizationId
    ? [
        { label: "Dashboard", href: "/dashboard" },
        {
          label: "Organization Overview",
          href: `/organizations/${activeOrganizationId}`,
        },
        {
          label: "Agent Management",
          href: `/organizations/${activeOrganizationId}/agents`,
        },
      ]
    : [{ label: "Dashboard", href: "/dashboard" }];

  function isLinkActive(label: string, href: string) {
    return (
      pathname === href ||
      (label === "Agent Management" && pathname.startsWith(`${href}/`))
    );
  }

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-[#39332D] bg-[#1B1917] lg:block">
        <div className="border-b border-[#39332D] px-6 py-6">
          <h1 className="text-xl font-bold tracking-wide">
            Agent<span className="text-[#FF6B1A]">Guard</span>
          </h1>
          <p className="mt-1 text-xs text-[#A8A29E]">
            AI Agent Security Platform
          </p>
        </div>

        <ActiveOrganization
          organizationId={organizationId}
          organizationName={organizationName}
        />

        <nav className="space-y-2 p-4">
          {navigationLinks.map((link) => {
            const isActive = isLinkActive(link.label, link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                className={`block rounded-lg px-4 py-3 text-sm font-medium transition ${
                  isActive
                    ? "bg-[#FF6B1A]/10 text-[#FF6B1A]"
                    : "text-[#A8A29E] hover:bg-[#24201C] hover:text-[#E8E4DF]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="absolute bottom-0 w-full border-t border-[#39332D] px-6 py-4">
          <p className="text-xs text-[#A8A29E]">Powered by Codyza</p>
        </div>
      </aside>

      {/* Mobile navigation */}
      <div className="lg:hidden">
        <header className="flex items-center justify-between border-b border-[#39332D] bg-[#1B1917] px-5 py-4">
          <h1 className="text-xl font-bold tracking-wide">
            Agent<span className="text-[#FF6B1A]">Guard</span>
          </h1>

          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            aria-expanded={isOpen}
            aria-controls="mobile-navigation"
            aria-label={isOpen ? "Close navigation" : "Open navigation"}
            className="rounded-lg border border-[#39332D] px-3 py-2 text-sm hover:border-[#FF6B1A]"
          >
            {isOpen ? "Close" : "Menu"}
          </button>
        </header>

        {isOpen && (
          <nav
            id="mobile-navigation"
            className="space-y-2 border-b border-[#39332D] bg-[#1B1917] p-4"
          >
            <ActiveOrganization
              organizationId={organizationId}
              organizationName={organizationName}
            />

            {navigationLinks.map((link) => {
              const isActive = isLinkActive(link.label, link.href);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setIsOpen(false)}
                  className={`block rounded-lg px-4 py-3 text-sm font-medium transition ${
                    isActive
                      ? "bg-[#FF6B1A]/10 text-[#FF6B1A]"
                      : "text-[#A8A29E] hover:bg-[#24201C] hover:text-[#E8E4DF]"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}

            <p className="px-4 py-2 text-xs text-[#A8A29E]">
              Powered by Codyza
            </p>
          </nav>
        )}
      </div>
    </>
  );
}
