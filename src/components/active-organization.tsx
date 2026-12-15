"use client";

import { useEffect, useSyncExternalStore } from "react";

type ActiveOrganizationProps = {
  organizationId?: string;
  organizationName?: string;
};

// Listen for organization changes in this tab or another browser tab.
function subscribeToOrganization(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("agentguard-organization-change", callback);

  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("agentguard-organization-change", callback);
  };
}

// Read the saved organization name from browser storage.
function getStoredOrganizationName() {
  return localStorage.getItem("agentguard-active-organization-name");
}

// Provide a consistent value during server rendering.
function getServerOrganizationName() {
  return null;
}

export default function ActiveOrganization({
  organizationId,
  organizationName,
}: ActiveOrganizationProps) {
  const storedOrganizationName = useSyncExternalStore(
    subscribeToOrganization,
    getStoredOrganizationName,
    getServerOrganizationName,
  );

  // Save the current organization's identity for future navigation.
  useEffect(() => {
    if (!organizationId || !organizationName) return;

    localStorage.setItem("agentguard-active-organization", organizationId);
    localStorage.setItem(
      "agentguard-active-organization-name",
      organizationName,
    );

    window.dispatchEvent(new Event("agentguard-organization-change"));
  }, [organizationId, organizationName]);

  const displayName = organizationName ?? storedOrganizationName;

  if (!displayName) return null;

  return (
    <div className="mx-4 mt-4 rounded-lg border border-[#49423C] bg-[#24201C] p-3">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-[#FF6B1A]" />
        <p className="text-[10px] font-semibold tracking-wider text-[#A8A29E]">
          ACTIVE ORGANIZATION
        </p>
      </div>

      <p className="mt-2 truncate text-sm font-semibold text-[#E8E4DF]">
        {displayName}
      </p>

      <p className="mt-1 text-xs text-[#A8A29E]">Current workspace</p>
    </div>
  );
}
