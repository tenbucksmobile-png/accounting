'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, BookOpen, TrendingUp, FileText, Upload, BarChart3,
  Receipt, LineChart, HandCoins, MapPin, Bitcoin,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type NavItem = { label: string; href: string; icon: any; soon?: boolean };

const groups: { title: string; items: NavItem[] }[] = [
  {
    title: 'tenbucks-mobile',
    items: [
      { label: 'Overview',           href: '/dashboard',                    icon: LayoutDashboard },
      { label: 'Transactions',       href: '/dashboard/transactions',       icon: TrendingUp },
      { label: 'Expense Claims',     href: '/dashboard/expense-claims',     icon: Receipt },
      { label: 'Import Bank CSV',    href: '/dashboard/import',             icon: Upload },
      { label: 'Chart of Accounts',  href: '/dashboard/accounts',           icon: BookOpen },
      { label: 'Management Reports', href: '/dashboard/management-reports', icon: BarChart3 },
      { label: 'Tax',                href: '/dashboard/reports',            icon: FileText },
    ],
  },
  {
    title: 'Maria J. Bonthuys — Wealth Builder',
    items: [
      { label: 'EasyEquities',       href: '/dashboard/easyequities',       icon: LineChart, soon: true },
      { label: 'Loan to Marius',     href: '/dashboard/loan',               icon: HandCoins, soon: true },
      { label: 'Property — Stand',   href: '/dashboard/property',           icon: MapPin,    soon: true },
      { label: 'Crypto',             href: '/dashboard/crypto',             icon: Bitcoin,   soon: true },
    ],
  },
];

export function NavSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-60 shrink-0 border-r bg-white flex flex-col min-h-screen">
      <div className="px-6 py-5 border-b">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Tenbucks</p>
        <p className="text-lg font-bold text-foreground leading-tight">Accounting</p>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-5">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map(({ label, href, icon: Icon, soon }) => {
                const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href));
                return (
                  <Link
                    key={href}
                    href={soon ? '#' : href}
                    aria-disabled={soon}
                    className={cn(
                      'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      soon && 'opacity-40 cursor-not-allowed pointer-events-none',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                    {soon && (
                      <span className="ml-auto text-[10px] font-semibold uppercase tracking-wide bg-muted px-1.5 py-0.5 rounded">
                        Soon
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="px-6 py-4 border-t space-y-1">
        <p className="text-xs text-muted-foreground">SA tax year: 1 Mar – 28 Feb</p>
        <p className="text-xs text-muted-foreground">Company tax (CIT): 27%</p>
        <a
          href="/api/auth/logout"
          className="block text-xs text-muted-foreground hover:text-foreground pt-2 transition-colors"
        >
          Sign out
        </a>
      </div>
    </aside>
  );
}
