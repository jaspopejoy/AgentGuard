"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import ActiveOrganization from "@/components/active-organization";

type DashboardNavigationProps = {
  organizationId?: string;
  organizationName?: string;
  canViewAudit?: boolean;
  canReviewApprovals?: boolean;
  canViewMembers?: boolean;
};

function subscribeToOrganization(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("agentguard-organization-change", callback);

  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("agentguard-organization-change", callback);
  };
}

function getStoredOrganization() {
  return localStorage.getItem("agentguard-active-organization");
}

function getServerOrganization() {
  return null;
}

export default function DashboardNavigation({
  organizationId,
  organizationName,
  canViewAudit = false,
  canReviewApprovals = false,
  canViewMembers = false,
}: DashboardNavigationProps) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  const storedOrganizationId = useSyncExternalStore(
    subscribeToOrganization,
    getStoredOrganization,
    getServerOrganization,
  );

  useEffect(() => {
    if (!organizationId) return;

    localStorage.setItem("agentguard-active-organization", organizationId);
    window.dispatchEvent(new Event("agentguard-organization-change"));
  }, [organizationId]);

  const activeOrganizationId = organizationId ?? storedOrganizationId;

  const workspaceLinks = activeOrganizationId
    ? [
        {
          label: "Agent Management",
          href: `/organizations/${activeOrganizationId}/agents`,
        },
        ...(canViewMembers
          ? [
              {
                label: "Members",
                href: `/organizations/${activeOrganizationId}/members`,
              },
            ]
          : []),
        ...(canReviewApprovals
          ? [
              {
                label: "Approvals",
                href: `/organizations/${activeOrganizationId}/approvals`,
              },
            ]
          : []),
        ...(canViewAudit
          ? [
              {
                label: "Audit History",
                href: `/organizations/${activeOrganizationId}/audit`,
              },
            ]
          : []),
      ]
    : [];

  const accountLinks = [{ label: "Dashboard", href: "/dashboard" }];

  function isLinkActive(href: string) {
    if (href === "/dashboard") {
      return pathname === href;
    }

    return (
      pathname === href ||
      (href.endsWith("/agents") && pathname.startsWith(`${href}/`)) ||
      (href.endsWith("/audit") && pathname.startsWith(`${href}/`)) ||
      (href.endsWith("/approvals") && pathname.startsWith(`${href}/`)) ||
      (href.endsWith("/members") && pathname.startsWith(`${href}/`))
    );
  }

  function renderLink(link: { label: string; href: string }) {
    const isActive = isLinkActive(link.href);

    return (
      <Link
        key={link.href}
        href={link.href}
        onClick={() => setIsOpen(false)}
        aria-current={isActive ? "page" : undefined}
        className={`flex items-center rounded-lg border-l-2 px-4 py-3 text-sm font-medium transition ${
          isActive
            ? "border-[#FF6B1A] bg-[#FF6B1A]/10 text-[#FF6B1A]"
            : "border-transparent text-[#A8A29E] hover:bg-[#24201C] hover:text-[#E8E4DF]"
        }`}
      >
        {link.label}
      </Link>
    );
  }

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-[#39332D] bg-[#1B1917] lg:block">
        <div className="border-b border-[#39332D] px-6 py-6">
          <div className="flex items-center gap-3">
            <Image
              src="/centrava-logo.png"
              alt="Centrava emblem"
              width={48}
              height={48}
              priority
              className="h-12 w-12 object-contain"
            />
            <div>
              <h1 className="text-xl font-bold tracking-wide text-[#E8E4DF]">
                CENTRAVA
              </h1>
              <p className="mt-1 text-xs text-[#A8A29E]">
                Your AI Agent Command Center
              </p>
            </div>
          </div>
        </div>

        <div className="px-4 py-4">
          <ActiveOrganization
            organizationId={organizationId}
            organizationName={organizationName}
          />

          {workspaceLinks.length > 0 && (
            <div className="mt-5">
              <p className="px-4 pb-2 text-xs font-semibold uppercase tracking-wider text-[#77716A]">
                Workspace
              </p>
              <nav aria-label="Workspace navigation" className="space-y-1">
                {workspaceLinks.map(renderLink)}
              </nav>
            </div>
          )}

          <div className="mt-5">
            <p className="px-4 pb-2 text-xs font-semibold uppercase tracking-wider text-[#77716A]">
              Account
            </p>
            <nav aria-label="Account navigation" className="space-y-1">
              {accountLinks.map(renderLink)}
            </nav>
          </div>
        </div>

        <div className="absolute bottom-0 w-full border-t border-[#39332D] px-6 py-4">
          <p className="text-xs text-[#A8A29E]">Powered by Codyza</p>
        </div>
      </aside>

      <div className="lg:hidden">
        <header className="flex items-center justify-between border-b border-[#39332D] bg-[#1B1917] px-5 py-4">
          <div className="flex items-center gap-3">
            <Image
              src="/centrava-logo.png"
              alt="Centrava emblem"
              width={36}
              height={36}
              priority
              className="h-9 w-9 object-contain"
            />
            <h1 className="text-lg font-bold tracking-wide text-[#E8E4DF]">
              CENTRAVA
            </h1>
          </div>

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
          <div
            id="mobile-navigation"
            className="border-b border-[#39332D] bg-[#1B1917] p-4"
          >
            <ActiveOrganization
              organizationId={organizationId}
              organizationName={organizationName}
            />

            {workspaceLinks.length > 0 && (
              <div className="mt-5">
                <p className="px-4 pb-2 text-xs font-semibold uppercase tracking-wider text-[#77716A]">
                  Workspace
                </p>
                <nav aria-label="Workspace navigation" className="space-y-1">
                  {workspaceLinks.map(renderLink)}
                </nav>
              </div>
            )}

            <div className="mt-5">
              <p className="px-4 pb-2 text-xs font-semibold uppercase tracking-wider text-[#77716A]">
                Account
              </p>
              <nav aria-label="Account navigation" className="space-y-1">
                {accountLinks.map(renderLink)}
              </nav>
            </div>

            <p className="mt-5 px-4 py-2 text-xs text-[#A8A29E]">
              Powered by Codyza
            </p>
          </div>
        )}
      </div>
    </>
  );
}
