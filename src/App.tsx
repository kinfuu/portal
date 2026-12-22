/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { User, Vacancy } from './types';
import { getStoredUser, setAuthToken, setStoredUser, api } from './api';
import { CandidatePortal } from './components/CandidatePortal';
import { RecruiterDashboard } from './components/RecruiterDashboard';
import { SystemAdminDashboard } from './components/SystemAdminDashboard';
import { AuthModal } from './components/AuthModal';
import { ContactModal } from './components/ContactModal';
import { CompanyHomePage } from './components/CompanyHomePage';
import {
  Briefcase,
  LogOut,
  LogIn,
  Shield,
  UserCheck,
  Building2,
  UserPlus,
  Eye,
  LayoutDashboard,
  Home,
  Phone,
  Menu,
  X,
  BookOpen
} from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(getStoredUser());
  const [activePage, setActivePage] = useState<'home' | 'vacancies' | 'console'>('home');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const [pendingVacancyToApply, setPendingVacancyToApply] = useState<Vacancy | null>(null);

  // Modals & Menu
  const [showContactModal, setShowContactModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Validate token on mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        if (currentUser) {
          const res = await api.getMe();
          setCurrentUser(res.user);
          setStoredUser(res.user);
        }
      } catch {
        setAuthToken(null);
        setStoredUser(null);
        setCurrentUser(null);
      }
    };
    checkAuth();
  }, []);

  const handleLogout = () => {
    setAuthToken(null);
    setStoredUser(null);
    setCurrentUser(null);
    setPendingVacancyToApply(null);
    setActivePage('home');
  };

  const handleOpenAuth = (pendingVacancy?: Vacancy, initialMode: 'login' | 'register' = 'login') => {
    setPendingVacancyToApply(pendingVacancy || null);
    setAuthInitialMode(initialMode);
    setShowAuthModal(true);
    setMobileMenuOpen(false);
  };

  const handleAuthSuccess = (user: User, vacancyToApply?: Vacancy | null) => {
    setCurrentUser(user);
    if (vacancyToApply) {
      setPendingVacancyToApply(vacancyToApply);
      setActivePage('vacancies');
    } else if (user.role === 'system_admin' || user.role === 'hr_admin' || user.role === 'hr_employee') {
      setActivePage('console');
    } else {
      setActivePage('vacancies');
    }
  };

  const handleGoHome = () => {
    setActivePage('home');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoVacancies = () => {
    setActivePage('vacancies');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isStaff =
    currentUser &&
    (currentUser.role === 'system_admin' ||
      currentUser.role === 'hr_admin' ||
      currentUser.role === 'hr_employee');

  // Helper for clean plain-text role label
  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'system_admin':
        return 'System Administrator';
      case 'hr_admin':
        return 'HR Director';
      case 'hr_employee':
        return 'HR Officer';
      default:
        return 'Applicant';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex flex-col">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={handleGoHome}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus:outline-none"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-800 text-white">
              <Briefcase className="h-4 w-4" />
            </span>
            <span className="text-lg font-extrabold tracking-tight text-slate-900">
              Vacancy
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Text Navigation */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <button
              onClick={handleGoHome}
              className={`relative py-5 whitespace-nowrap shrink-0 transition-colors ${
                activePage === 'home'
                  ? 'text-emerald-800 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Home
              {activePage === 'home' && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-800" />
              )}
            </button>

            <button
              onClick={handleGoVacancies}
              className={`relative py-5 whitespace-nowrap shrink-0 transition-colors ${
                activePage === 'vacancies'
                  ? 'text-emerald-800 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {currentUser?.role === 'applicant' ? 'My Application & Exam' : 'Vacancies'}
              {activePage === 'vacancies' && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-800" />
              )}
            </button>

            {isStaff && (
              <button
                onClick={() => setActivePage('console')}
                className={`relative py-5 whitespace-nowrap shrink-0 transition-colors ${
                  activePage === 'console'
                    ? 'text-emerald-800 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Console
                {activePage === 'console' && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-800" />
                )}
              </button>
            )}

            <button
              onClick={() => setShowContactModal(true)}
              className="py-5 text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 transition-colors"
            >
              Contact
            </button>
          </nav>

          {/* Zone 3: Primary Action / Account */}
          <div className="flex items-center gap-3 shrink-0">
            {currentUser ? (
              <div className="flex items-center gap-3">
                <div className="hidden sm:block text-right leading-tight">
                  <div className="text-xs font-semibold text-slate-900 truncate max-w-[160px]">
                    {currentUser.fullName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {getRoleLabel(currentUser.role)}
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition whitespace-nowrap shrink-0"
                  title="Sign Out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleOpenAuth(undefined, 'register')}
                  className="hidden sm:inline-flex items-center rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 transition whitespace-nowrap shrink-0"
                >
                  Create Account
                </button>
                <button
                  onClick={() => handleOpenAuth(undefined, 'login')}
                  className="inline-flex items-center rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 transition whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              </div>
            )}

            {/* Mobile Menu Button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-100"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 text-sm font-medium text-slate-700 shadow-sm">
            <button
              onClick={handleGoHome}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 transition ${
                activePage === 'home' ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'hover:bg-slate-50'
              }`}
            >
              <Home className="h-4 w-4" />
              <span>Home</span>
            </button>

            <button
              onClick={handleGoVacancies}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 transition ${
                activePage === 'vacancies' ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'hover:bg-slate-50'
              }`}
            >
              {currentUser?.role === 'applicant' ? (
                <>
                  <BookOpen className="h-4 w-4" />
                  <span>My Application & Exam</span>
                </>
              ) : (
                <>
                  <Briefcase className="h-4 w-4" />
                  <span>Vacancies</span>
                </>
              )}
            </button>

            {isStaff && (
              <button
                onClick={() => {
                  setActivePage('console');
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 transition ${
                  activePage === 'console' ? 'bg-emerald-50 text-emerald-900 font-semibold' : 'hover:bg-slate-50'
                }`}
              >
                <LayoutDashboard className="h-4 w-4" />
                <span>Console</span>
              </button>
            )}

            <button
              onClick={() => {
                setShowContactModal(true);
                setMobileMenuOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 hover:bg-slate-50 transition"
            >
              <Phone className="h-4 w-4" />
              <span>Contact</span>
            </button>

            {!currentUser && (
              <div className="pt-2 mt-2 border-t border-slate-100 flex flex-col gap-2">
                <button
                  onClick={() => handleOpenAuth(undefined, 'login')}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-800 py-2.5 text-xs font-semibold text-white"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Sign In</span>
                </button>
                <button
                  onClick={() => handleOpenAuth(undefined, 'register')}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Create Account</span>
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        {activePage === 'home' ? (
          <CompanyHomePage onExploreVacancies={handleGoVacancies} />
        ) : activePage === 'console' && isStaff ? (
          currentUser?.role === 'system_admin' ? (
            <SystemAdminDashboard
              currentUser={currentUser}
              onLogout={handleLogout}
              onPreviewPublicPortal={handleGoVacancies}
            />
          ) : (
            <RecruiterDashboard
              currentUser={currentUser!}
              onLogout={handleLogout}
              onPreviewPublicPortal={handleGoVacancies}
            />
          )
        ) : (
          <CandidatePortal
            currentUser={currentUser}
            onOpenAuth={(vac, mode) => handleOpenAuth(vac, mode)}
            pendingVacancyToApply={pendingVacancyToApply}
            onClearPendingVacancy={() => setPendingVacancyToApply(null)}
          />
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4">
          <p>All rights reserved · Developed by Kinfu Tura</p>
        </div>
      </footer>

      {/* Auth Modal */}
      {showAuthModal && (
        <AuthModal
          initialMode={authInitialMode}
          pendingVacancy={pendingVacancyToApply}
          onSuccess={handleAuthSuccess}
          onClose={() => setShowAuthModal(false)}
        />
      )}

      {/* Contact Modal - Only email & phone number */}
      {showContactModal && (
        <ContactModal onClose={() => setShowContactModal(false)} />
      )}
    </div>
  );
}
