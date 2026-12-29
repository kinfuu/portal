import React, { useState } from 'react';
import { Briefcase, Search, Menu, X, LogOut } from 'lucide-react';
import { User } from '../types';

export interface WorkspaceNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  count?: number;
  active?: boolean;
  onClick: () => void;
  externalHref?: string;
}

interface WorkspaceShellProps {
  currentUser: User;
  roleLabel: string;
  pageTitle: string;
  pageSubtitle: string;
  searchValue?: string;
  searchPlaceholder?: string;
  onSearchChange?: (value: string) => void;
  onSearchSubmit?: () => void;
  primaryNav: WorkspaceNavItem[];
  toolNav?: WorkspaceNavItem[];
  headerActions?: React.ReactNode;
  onBrandClick?: () => void;
  onLogout?: () => void;
  children: React.ReactNode;
}

function getInitials(name?: string) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '');
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  currentUser,
  roleLabel,
  pageTitle,
  pageSubtitle,
  searchValue = '',
  searchPlaceholder = 'Search here...',
  onSearchChange,
  onSearchSubmit,
  primaryNav,
  toolNav = [],
  headerActions,
  onBrandClick,
  onLogout,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderNavItem = (item: WorkspaceNavItem) => {
    const Icon = item.icon;
    const isActive = Boolean(item.active);
    const inner = (
      <>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
            isActive
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-transparent text-blue-600/80 group-hover:bg-blue-50 group-hover:text-blue-600'
          }`}
        >
          <Icon className="h-4 w-4" />
        </span>
        <span className="truncate flex-1 text-left">{item.label}</span>
        {typeof item.count === 'number' && (
          <span
            className={`text-xs font-semibold tabular-nums ${
              isActive ? 'text-blue-600' : 'text-slate-400'
            }`}
          >
            {item.count}
          </span>
        )}
      </>
    );

    const baseClasses = `group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] transition-colors whitespace-nowrap ${
      isActive
        ? 'bg-[#EEF4FF] font-semibold text-blue-600'
        : 'font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-900'
    }`;

    if (item.externalHref) {
      return (
        <a
          key={item.id}
          href={item.externalHref}
          target="_blank"
          rel="noopener noreferrer"
          className={baseClasses}
          onClick={() => setMobileOpen(false)}
        >
          {inner}
        </a>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          item.onClick();
          setMobileOpen(false);
        }}
        className={baseClasses}
      >
        {inner}
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Brand header */}
      <div className="flex h-18 items-center justify-between px-5 pt-2">
        <button
          type="button"
          onClick={onBrandClick}
          className="flex items-center gap-2.5 text-left focus:outline-none whitespace-nowrap shrink-0"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Briefcase className="h-4.5 w-4.5" />
          </span>
          <span className="text-[19px] font-extrabold tracking-tight text-slate-900">
            Vacancy
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Sidebar search */}
      {onSearchChange && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit?.();
          }}
          className="px-4 pb-3 pt-1"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full rounded-xl border border-slate-200/80 bg-[#F8FAFD] py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100 transition"
            />
          </div>
        </form>
      )}

      {/* Main Navigation */}
      <div className="flex-1 overflow-y-auto px-3.5 py-2 space-y-5">
        <nav className="space-y-1" aria-label="Workspace navigation">
          {primaryNav.map(renderNavItem)}
        </nav>

        {toolNav.length > 0 && (
          <div className="space-y-1.5 pt-2">
            <div className="px-3 text-[11px] font-semibold text-slate-400">
              Tools
            </div>
            <nav className="space-y-1" aria-label="Tools navigation">
              {toolNav.map(renderNavItem)}
            </nav>
          </div>
        )}
      </div>

      {/* User Footer */}
      <div className="border-t border-slate-100 p-3.5">
        <div className="flex items-center gap-2.5 rounded-xl bg-[#F8FAFD] px-2.5 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold uppercase text-white">
            {getInitials(currentUser.fullName)}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-xs font-semibold text-slate-900">
              {currentUser.fullName}
            </div>
            <div className="truncate text-[11px] text-slate-500">
              {roleLabel}
            </div>
          </div>
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-rose-600 transition shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-[#F4F7FC] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[248px] lg:shrink-0 lg:flex-col border-r border-slate-200/70 bg-white sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-[264px] max-w-[85vw] flex-col shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Workspace Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200/50 bg-[#F4F7FC]/95 backdrop-blur-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-extrabold tracking-tight text-slate-900 sm:text-[24px]">
                  {pageTitle}
                </h1>
                <p className="truncate text-xs text-slate-500 sm:text-[13px]">
                  {pageSubtitle}
                </p>
              </div>
            </div>

            {headerActions && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {headerActions}
              </div>
            )}
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 px-4 pb-8 pt-2 sm:px-7 space-y-5">
          {children}
        </main>
      </div>
    </div>
  );
};

interface KpiProgressCardProps {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  progress?: number; // 0..100
  active?: boolean;
  onClick?: () => void;
  subtitle?: string;
}

export const KpiProgressCard: React.FC<KpiProgressCardProps> = ({
  label,
  value,
  icon: Icon,
  progress = 60,
  active = false,
  onClick,
  subtitle,
}) => {
  const pct = Math.max(value > 0 ? 12 : 4, Math.min(100, Math.round(progress)));
  const content = (
    <div className="flex flex-col justify-between gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-left">
          <div className="truncate text-[13px] font-medium text-slate-500">
            {label}
          </div>
          <div className="mt-1.5 text-[28px] font-bold leading-none tracking-tight text-slate-900 tabular-nums">
            {value}
          </div>
          {subtitle && (
            <div className="mt-1.5 truncate text-[11px] text-slate-400">
              {subtitle}
            </div>
          )}
        </div>
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
          <Icon className="h-5 w-5" />
        </div>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-blue-600 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );

  const baseClass = `surface-card rounded-2xl p-5 text-left transition ${
    active ? 'ring-2 ring-blue-500/30 border-blue-200' : ''
  } ${onClick ? 'cursor-pointer surface-card-hover w-full' : ''}`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
};

