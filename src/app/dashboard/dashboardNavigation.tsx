"use client";

import Link from "next/link";
import { useState } from "react";

export default function DashboardNavigation() {
  const [isOpen, setIsOpen] = useState(false);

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

        <nav className="space-y-2 p-4">
          <Link
            href="/dashboard"
            className="block rounded-lg bg-[#FF6B1A]/10 px-4 py-3 text-sm font-medium text-[#FF6B1A]"
          >
            Overview
          </Link>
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
            <Link
              href="/dashboard"
              onClick={() => setIsOpen(false)}
              className="block rounded-lg bg-[#FF6B1A]/10 px-4 py-3 text-sm font-medium text-[#FF6B1A]"
            >
              Overview
            </Link>

            <p className="px-4 py-2 text-xs text-[#A8A29E]">
              Powered by Codyza
            </p>
          </nav>
        )}
      </div>
    </>
  );
}
