'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Inbox,
  FileEdit,
  DollarSign,
  HelpCircle,
  Settings,
  LogOut,
  ExternalLink,
  Search,
  Download,
  Trash2,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Save,
  Plus,
  Shield,
  CheckCircle2,
  AlertCircle,
  Upload,
  Image as ImageIcon,
  Database,
  Activity,
  MailCheck,
  MailWarning,
  ArrowUpRight,
  Layers,
  X,
  Check,
  KeyRound,
  ArrowRight,
} from 'lucide-react';
import { formatEuroDE, formatEuroIntDE } from '@/lib/calculator.js';
import { HeroSection } from './HeroSection.jsx';
import { BesserVermietenSection } from './BesserVermietenSection.jsx';
import { PlanOverviewSection } from './PlanOverviewSection.jsx';
import { ComparisonTableSection } from './ComparisonTableSection.jsx';
import { CalculatorSection } from './CalculatorSection.jsx';
import { AppSection } from './AppSection.jsx';
import { TrustSection } from './TrustSection.jsx';
import { FaqSection } from './FaqSection.jsx';
import { ContactSection } from './ContactSection.jsx';
import { Footer } from './Footer.jsx';

/** Sections that must be manageable even if the stored list predates them. */
const MANAGEABLE_EXTRA_SECTIONS = [
  {
    after: 'plans',
    section: {
      id: 'comparison',
      label: 'Paket-Vergleichstabelle',
      visible: true,
      badge: 'PREISE AB DEM 1. FAHRZEUG',
      title: 'Für jeden das passende Paket',
      subtitle:
        'Maßgeschneiderte Lösungen für Deinen Bedarf: Transparente Konditionen ab dem 1. Fahrzeug mit verlässlichen Jahresbeiträgen.',
    },
  },
  {
    after: 'trust',
    section: {
      id: 'app',
      label: 'CVB Vermieter-App',
      visible: true,
      badge: 'MOBILE VERMIETER-APP',
      title: 'Mehr erfahren in unserer',
      accentWord: 'CVB Vermieter-APP',
      subtitle:
        'Wer mehr über den Caravan-Vermieter-Bund erfahren möchte, kann sich die CVB Vermieter-App auf sein Smartphone laden und hat als Kunde alle Informationen jederzeit griffbereit.',
    },
  },
];

/**
 * Which editable fields each section actually renders on the website.
 * Only fields listed here are offered in the editor, so the admin never
 * edits text that nothing displays.
 */
const SECTION_FIELDS = {
  hero: { accent: true, subtitle: true, body: true, cta: true, image: true },
  intro: { accent: true, subtitle: true, body: true },
  calculator: { accent: true, subtitle: true },
  plans: { accent: true, subtitle: true },
  comparison: { accent: true, subtitle: true },
  trust: { accent: true, subtitle: true, image: true, items: true },
  app: { accent: true, subtitle: true },
  faq: { subtitle: true },
  contact: { accent: true, subtitle: true },
};

const fieldsFor = (id) =>
  SECTION_FIELDS[id] || { accent: true, subtitle: true, body: true };

export const AdminPanel = ({ initialAuthenticated }) => {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState(null);
  const [loginLoading, setLoginLoading] = useState(false);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [loadingData, setLoadingData] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  const [requests, setRequests] = useState([]);
  const [sections, setSections] = useState([]);
  const [insuranceConfig, setInsuranceConfig] = useState(null);
  const [faqs, setFaqs] = useState([]);
  const [settings, setSettings] = useState(null);
  const [auditLog, setAuditLog] = useState([]);
  const [dbStats, setDbStats] = useState(null);
  const [availableImages, setAvailableImages] = useState([]);
  const [uploadingSectionId, setUploadingSectionId] = useState(null);
  const [editingSectionId, setEditingSectionId] = useState(null);
  const [quickJumpSection, setQuickJumpSection] = useState('hero');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Requests filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Password change
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');

  const notify = (msg, isError = false) => {
    if (isError) {
      setErrorMessage(msg);
      setSaveMessage(null);
    } else {
      setSaveMessage(msg);
      setErrorMessage(null);
    }
    setTimeout(() => {
      setSaveMessage(null);
      setErrorMessage(null);
    }, 4500);
  };

  const fetchAdminData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [res, uploadRes] = await Promise.all([
        fetch('/api/admin/data', { cache: 'no-store' }),
        fetch('/api/admin/upload', { cache: 'no-store' }).catch(() => null),
      ]);
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const data = await res.json();
      setRequests(data.requests || []);
      // Installations created before a section existed still need to manage it,
      // so any missing default section is inserted after its anchor section.
      const loadedSections = [...(data.sections || [])];
      if (loadedSections.length > 0) {
        for (const { after, section } of MANAGEABLE_EXTRA_SECTIONS) {
          if (loadedSections.some((s) => s.id === section.id)) continue;
          const anchorIdx = loadedSections.findIndex((s) => s.id === after);
          loadedSections.splice(
            anchorIdx >= 0 ? anchorIdx + 1 : loadedSections.length,
            0,
            { ...section }
          );
        }
      }
      setSections(loadedSections.map((s, i) => ({ ...s, order: i + 1 })));
      setInsuranceConfig(data.insuranceConfig || null);
      setFaqs(data.faqs || []);
      setSettings(data.generalSettings || null);
      setAuditLog(data.auditLog || []);
      setDbStats(data.dbStats || null);
      if (uploadRes && uploadRes.ok) {
        const upData = await uploadRes.json();
        setAvailableImages(upData.images || []);
      }
    } catch {
      notify('Fehler beim Laden der Admin-Daten.', true);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated) {
      fetchAdminData();
    }
  }, [authenticated, fetchAdminData]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setLoginError(json.error || 'Anmeldung fehlgeschlagen.');
      } else {
        setPassword('');
        setAuthenticated(true);
      }
    } catch {
      setLoginError('Netzwerkfehler bei der Anmeldung.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    setAuthenticated(false);
  };

  // --- Requests Actions ---
  const handleRequestUpdate = async (id, patch) => {
    const res = await fetch(`/api/admin/requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const json = await res.json();
      setRequests((prev) =>
        prev.map((r) => (r.id === id ? json.request : r))
      );
      notify('Anfrage aktualisiert.');
    } else {
      notify('Aktualisierung fehlgeschlagen.', true);
    }
  };

  const handleRequestDelete = async (id) => {
    if (!confirm('Anfrage wirklich unwiderruflich löschen?')) return;
    const res = await fetch(`/api/admin/requests/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setRequests((prev) => prev.filter((r) => r.id !== id));
      notify('Anfrage gelöscht.');
    } else {
      notify('Löschen fehlgeschlagen.', true);
    }
  };

  // --- Sections Actions ---
  const moveSection = (index, direction) => {
    if (sections[index]?.id === 'hero') return;
    const target = index + direction;
    const minIndex = sections[0]?.id === 'hero' ? 1 : 0;
    if (target < minIndex || target >= sections.length) return;
    const copy = [...sections];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setSections(copy.map((s, i) => ({ ...s, order: i + 1 })));
  };

  const saveSections = async () => {
    const res = await fetch('/api/admin/sections', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sections }),
    });
    if (res.ok) {
      notify('Startseiten-Sektionen gespeichert und sofort live!');
      fetchAdminData();
    } else {
      notify('Fehler beim Speichern der Sektionen.', true);
    }
  };

  const handleSectionImageUpload = async (sectionIdx, sectionId, file) => {
    if (!file) return;
    setUploadingSectionId(sectionId);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        notify(json.error || 'Bildupload fehlgeschlagen.', true);
        return;
      }
      setSections((prev) =>
        prev.map((s, i) => (i === sectionIdx ? { ...s, image: json.url } : s))
      );
      setAvailableImages((prev) =>
        prev.includes(json.url) ? prev : [json.url, ...prev]
      );
      notify('Bild hochgeladen! Klicken Sie auf „Änderungen speichern“, um es live zu schalten.');
    } catch {
      notify('Netzwerkfehler beim Bildupload.', true);
    } finally {
      setUploadingSectionId(null);
    }
  };

  // --- Insurance Config Actions ---
  const saveInsuranceConfig = async () => {
    if (!insuranceConfig) return;
    const res = await fetch('/api/admin/insurance-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ insuranceConfig }),
    });
    if (res.ok) {
      notify('Preise & Tarifregeln gespeichert und sofort im Rechner aktiv!');
    } else {
      notify('Fehler beim Speichern der Tarifkonfiguration.', true);
    }
  };

  // --- FAQs Actions ---
  const moveFaq = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= faqs.length) return;
    const copy = [...faqs];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setFaqs(copy.map((f, i) => ({ ...f, sortOrder: i + 1 })));
  };

  const saveFaqs = async () => {
    const res = await fetch('/api/admin/faqs', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ faqs }),
    });
    if (res.ok) {
      notify('FAQs gespeichert!');
    } else {
      notify('Fehler beim Speichern der FAQs.', true);
    }
  };

  // --- CVB-Basic price editor helpers ---
  const basicCfg = insuranceConfig?.cvbBasic;
  const setBasic = (patch) =>
    setInsuranceConfig({
      ...insuranceConfig,
      cvbBasic: { ...insuranceConfig.cvbBasic, ...patch },
    });
  const setBasicVehicle = (vehicle, patch) =>
    setBasic({
      [vehicle]: { ...insuranceConfig.cvbBasic[vehicle], ...patch },
    });
  const setBasicStep = (vehicle, index, patch) => {
    const steps = [...(insuranceConfig.cvbBasic[vehicle].veruntreuungSteps || [])];
    steps[index] = { ...steps[index], ...patch };
    setBasicVehicle(vehicle, { veruntreuungSteps: steps });
  };

  // --- Settings Actions ---
  const saveSettings = async () => {
    if (!settings) return;
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        generalSettings: settings,
        currentPassword: newPw ? currentPw : undefined,
        newPassword: newPw || undefined,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setCurrentPw('');
      setNewPw('');
      notify('Einstellungen gespeichert!');
    } else {
      notify(json.error || 'Fehler beim Speichern.', true);
    }
  };

  if (!authenticated) {
    return (
      <div className="min-h-screen w-full bg-[#F8F7F0] text-[#384808] flex items-center justify-center p-4 sm:p-8 relative overflow-hidden">
        <div className="absolute -top-28 -left-28 w-[460px] h-[460px] rounded-full bg-[#A09048]/10 blur-[130px] pointer-events-none" />
        <div className="absolute -bottom-28 -right-28 w-[420px] h-[420px] rounded-full bg-[#889028]/10 blur-[130px] pointer-events-none" />

        <div className="relative z-10 bg-white rounded-[32px] border border-[#A09048]/35 shadow-[0_24px_70px_-20px_rgba(56,72,8,0.18)] max-w-md w-full p-7 sm:p-9 space-y-6">
          <div className="flex items-center gap-3.5 pb-4 border-b border-[#A09048]/20">
            <div className="w-11 h-11 rounded-xl bg-[#384808] border-2 border-[#A09048] text-white flex items-center justify-center font-spartan font-black text-base shadow-sm shrink-0">
              <span className="text-[#A09048]">CVB</span>
            </div>
            <div>
              <span className="font-spartan font-black text-xl tracking-tight text-[#242E05] block leading-none">
                CVB-VERSICHERUNG<span className="text-[#A09048]">.</span>
              </span>
              <span className="text-[10px] font-bold text-[#A09048] tracking-widest uppercase block mt-1">
                ADMIN CENTER
              </span>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block font-spartan font-bold text-xs uppercase tracking-wider text-[#384808] mb-1.5">
                Administrator E-Mail
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-Mail-Adresse eingeben"
                className="w-full px-4 py-3 rounded-2xl border border-[#A09048]/35 text-sm font-medium text-[#242E05] bg-white focus:outline-none focus:border-[#384808] focus:ring-2 focus:ring-[#384808]/15"
              />
            </div>

            <div>
              <label className="block font-spartan font-bold text-xs uppercase tracking-wider text-[#384808] mb-1.5">
                Zugangspasswort
              </label>
              <div className="relative">
                <KeyRound className="absolute left-4 top-3.5 text-[#A09048]" size={18} />
                <input
                  type={showLoginPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Passwort eingeben..."
                  className="w-full pl-11 pr-11 py-3 rounded-2xl border border-[#A09048]/35 text-sm font-medium text-[#242E05] bg-white focus:outline-none focus:border-[#384808] focus:ring-2 focus:ring-[#384808]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  className="absolute right-3.5 top-3 text-stone-400 hover:text-[#384808] p-0.5 rounded cursor-pointer"
                  aria-label={showLoginPassword ? 'Passwort verbergen' : 'Passwort anzeigen'}
                >
                  {showLoginPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {loginError && (
              <div className="flex items-center gap-2 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                <AlertCircle size={15} className="shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="tech-cta-primary w-full justify-between h-13 text-sm mt-2 cursor-pointer"
            >
              <span>{loginLoading ? 'PRÜFE...' : 'SICHER ANMELDEN'}</span>
              <span className="tech-ci">
                <ArrowRight size={17} />
              </span>
            </button>
          </form>

          <div className="text-center pt-1">
            <Link
              href="/"
              className="w-full py-2 text-xs font-bold text-[#585828] hover:text-[#384808] text-center transition-colors block"
            >
              ← Zurück zur öffentlichen Startseite
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const filteredRequests = requests.filter((r) => {
    const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      r.name.toLowerCase().includes(q) ||
      r.email.toLowerCase().includes(q) ||
      r.chosenPlan.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const newRequestsCount = requests.filter((r) => r.status === 'neu').length;

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'requests', label: 'Anfragen', badge: newRequestsCount, icon: Inbox },
    { id: 'sections', label: 'Content Management', icon: Layers },
    { id: 'settings', label: 'Einstellungen', icon: Settings },
  ];

  return (
    <div className="min-h-screen w-full bg-[#F8F7F0] text-[#384808] flex flex-col antialiased selection:bg-[#A09048] selection:text-white">
      {/* CVB-Office Full-Width White Glass Topbar */}
      <header className="sticky top-0 z-50 w-full bg-white/95 backdrop-blur-xl border-b border-[#A09048]/25 shadow-xs px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Brand Logo & Title */}
        <div
          onClick={() => {
            setActiveTab('dashboard');
            setEditingSectionId(null);
          }}
          className="flex items-center gap-3 cursor-pointer group"
        >
          <div className="w-10 h-10 rounded-xl bg-[#384808] border-2 border-[#A09048] text-white flex items-center justify-center font-spartan font-black text-base shadow-sm group-hover:scale-105 transition-transform">
            <span className="text-[#A09048]">CVB</span>
          </div>
          <div>
            <span className="font-spartan font-black text-base sm:text-lg tracking-tight text-[#242E05] block leading-none">
              CVB-VERSICHERUNG<span className="text-[#A09048]">.</span>
            </span>
            <span className="text-[10px] font-bold text-[#A09048] tracking-widest uppercase block mt-0.5">
              ADMIN CENTER
            </span>
          </div>
        </div>

        {/* Center Pill Navigation (matching cvb-office) */}
        <nav className="flex flex-wrap items-center gap-1 bg-[#F4F2E6] p-1.5 rounded-2xl border border-[#A09048]/25 shadow-xs order-3 xl:order-2 w-full xl:w-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setEditingSectionId(null);
                }}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs font-spartan font-black uppercase tracking-wider transition-all cursor-pointer ${
                  active
                    ? 'bg-[#384808] text-white shadow-sm'
                    : 'text-[#585828] hover:text-[#242E05] hover:bg-white/60'
                }`}
              >
                <Icon size={15} className={active ? 'text-[#A09048]' : 'text-[#585828]'} />
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                      active ? 'bg-[#A09048] text-[#172002]' : 'bg-[#384808] text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Action Controls */}
        <div className="flex items-center gap-2.5 order-2 xl:order-3">
          <Link
            href="/"
            target="_blank"
            rel="noopener"
            className="tech-cta-primary h-10 text-xs px-3 sm:px-4 cursor-pointer"
            title="Öffentliche Seite im neuen Tab ansehen"
          >
            <span className="hidden sm:inline">SEITE ANSEHEN</span>
            <span className="sm:hidden">SEITE</span>
            <span className="tech-ci w-6 h-6">
              <ArrowUpRight size={13} />
            </span>
          </Link>

          <button
            onClick={handleLogout}
            className="p-2.5 text-[#585828] hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors cursor-pointer border border-[#A09048]/20"
            title="Sicher abmelden"
          >
            <LogOut size={17} />
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Global Feedback Toast */}
        {(saveMessage || errorMessage) && (
          <div className="max-w-[1720px] w-full mx-auto px-4 sm:px-8 pt-4">
            {saveMessage && (
              <div className="flex items-center gap-2.5 rounded-2xl bg-[#F4F2E6] border border-[#889028]/50 px-4 py-3 text-sm font-semibold text-[#384808] shadow-sm">
                <CheckCircle2 size={18} className="text-[#889028] shrink-0" />
                <span>{saveMessage}</span>
              </div>
            )}
            {errorMessage && (
              <div className="flex items-center gap-2.5 rounded-2xl bg-red-50 border border-red-300 px-4 py-3 text-sm font-semibold text-red-800">
                <AlertCircle size={18} className="shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>
        )}

        {/* Content Management renders full-bleed; other tabs use centered container */}
        <main className={activeTab === 'sections' ? 'flex-1 w-full flex flex-col' : 'flex-1 w-full max-w-[1720px] mx-auto px-4 sm:px-8 lg:px-12 py-8 space-y-8'}>
          {loadingData ? (
            <div className="bg-white rounded-[28px] border border-[#A09048]/30 p-10 text-center text-sm text-[#585828] shadow-sm">
              Lade Admin-Daten...
            </div>
          ) : (
            <>
              {/* 1. DASHBOARD (matching cvb-office Executive Welcome + 01-04 KPI Cards) */}
              {activeTab === 'dashboard' && (
                <div className="space-y-8">
                  <div className="bg-[#F4F2E6] p-7 sm:p-10 rounded-[32px] border border-[#A09048]/35 shadow-xs relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-80 h-80 bg-[#A09048]/10 rounded-full blur-3xl pointer-events-none" />
                    <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div>
                        <h1 className="font-spartan font-black text-3xl sm:text-4xl lg:text-5xl uppercase tracking-tight text-[#242E05]">
                          WILLKOMMEN IM ADMIN<span className="text-[#889028]">.</span>
                        </h1>
                        <p className="text-sm sm:text-base text-[#585828] font-normal leading-relaxed mt-2 max-w-2xl">
                          Über die obere Navigation gelangst Du direkt zu den <strong>Anfragen</strong>, in das <strong>Content Management</strong> (live auf der Startseite klicken &amp; bearbeiten) oder zu den <strong>Tarifen 2027</strong>.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('sections')}
                        className="tech-cta-primary h-12 text-xs cursor-pointer shrink-0"
                      >
                        <span>ZUM CONTENT MANAGEMENT</span>
                        <span className="tech-ci">
                          <Layers size={16} />
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* 4 Clickable Metric KPI Cards (01-04 watermark style) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('neu');
                        setActiveTab('requests');
                      }}
                      className="text-left bg-white p-7 rounded-[28px] border border-[#A09048]/30 shadow-[0_12px_35px_-15px_rgba(56,72,8,0.08)] hover:shadow-xl hover:-translate-y-1 hover:border-[#A09048] transition-all relative overflow-hidden group flex flex-col justify-between cursor-pointer"
                    >
                      <span className="absolute -bottom-3 -right-2 font-spartan font-black text-7xl text-[#384808]/10 group-hover:text-[#A09048]/25 transition-colors select-none pointer-events-none">
                        01
                      </span>
                      <div className="w-full">
                        <div className="flex items-center justify-between mb-4">
                          <span className="font-spartan font-black text-xs uppercase tracking-wider text-[#585828]">
                            NEUE ANFRAGEN
                          </span>
                          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center border border-amber-200">
                            <Inbox size={18} />
                          </div>
                        </div>
                        <div className="font-spartan font-black text-5xl text-[#242E05] tabular-nums tracking-tight">
                          {newRequestsCount}
                        </div>
                        <p className="text-xs text-[#585828] mt-2">Warten auf Bearbeitung</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('all');
                        setActiveTab('requests');
                      }}
                      className="text-left bg-white p-7 rounded-[28px] border border-[#A09048]/30 shadow-[0_12px_35px_-15px_rgba(56,72,8,0.08)] hover:shadow-xl hover:-translate-y-1 hover:border-[#A09048] transition-all relative overflow-hidden group flex flex-col justify-between cursor-pointer"
                    >
                      <span className="absolute -bottom-3 -right-2 font-spartan font-black text-7xl text-[#384808]/10 group-hover:text-[#A09048]/25 transition-colors select-none pointer-events-none">
                        02
                      </span>
                      <div className="w-full">
                        <div className="flex items-center justify-between mb-4">
                          <span className="font-spartan font-black text-xs uppercase tracking-wider text-[#585828]">
                            ANFRAGEN GESAMT
                          </span>
                          <div className="w-10 h-10 rounded-xl bg-[#F4F2E6] text-[#384808] flex items-center justify-center border border-[#A09048]/30">
                            <CheckCircle2 size={18} />
                          </div>
                        </div>
                        <div className="font-spartan font-black text-5xl text-[#242E05] tabular-nums tracking-tight">
                          {requests.length}
                        </div>
                        <p className="text-xs text-[#585828] mt-2">
                          In Bearbeitung: {requests.filter((r) => r.status === 'in_bearbeitung').length} · Erledigt: {requests.filter((r) => r.status === 'erledigt').length}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('sections')}
                      className="text-left bg-white p-7 rounded-[28px] border border-[#A09048]/30 shadow-[0_12px_35px_-15px_rgba(56,72,8,0.08)] hover:shadow-xl hover:-translate-y-1 hover:border-[#A09048] transition-all relative overflow-hidden group flex flex-col justify-between cursor-pointer"
                    >
                      <span className="absolute -bottom-3 -right-2 font-spartan font-black text-7xl text-[#384808]/10 group-hover:text-[#A09048]/25 transition-colors select-none pointer-events-none">
                        03
                      </span>
                      <div className="w-full">
                        <div className="flex items-center justify-between mb-4">
                          <span className="font-spartan font-black text-xs uppercase tracking-wider text-[#585828]">
                            AKTIVE SEKTIONEN
                          </span>
                          <div className="w-10 h-10 rounded-xl bg-[#F4F2E6] text-[#384808] flex items-center justify-center border border-[#A09048]/30">
                            <Layers size={18} />
                          </div>
                        </div>
                        <div className="font-spartan font-black text-5xl text-[#242E05] tabular-nums tracking-tight">
                          {sections.filter((s) => s.visible).length}/{sections.length}
                        </div>
                        <p className="text-xs text-[#585828] mt-2">
                          FAQs aktiv: {faqs.filter((f) => f.visible !== false).length}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('sections');
                        setEditingSectionId('calculator');
                      }}
                      className="text-left bg-white p-7 rounded-[28px] border border-[#A09048]/30 shadow-[0_12px_35px_-15px_rgba(56,72,8,0.08)] hover:shadow-xl hover:-translate-y-1 hover:border-[#A09048] transition-all relative overflow-hidden group flex flex-col justify-between cursor-pointer"
                    >
                      <span className="absolute -bottom-3 -right-2 font-spartan font-black text-7xl text-[#384808]/10 group-hover:text-[#A09048]/25 transition-colors select-none pointer-events-none">
                        04
                      </span>
                      <div className="w-full">
                        <div className="flex items-center justify-between mb-4">
                          <span className="font-spartan font-black text-xs uppercase tracking-wider text-[#585828]">
                            DATENBANK
                          </span>
                          <div className="w-10 h-10 rounded-xl bg-[#384808] text-[#A09048] flex items-center justify-center">
                            <Database size={18} />
                          </div>
                        </div>
                        <div className="font-spartan font-black text-2xl text-[#242E05] tracking-tight mt-2">
                          {dbStats?.engine || 'PostgreSQL'}
                        </div>
                        <p className="text-xs text-[#585828] mt-2">Verbunden &amp; synchron</p>
                      </div>
                    </button>
                  </div>

                  {/* Audit Log */}
                  <div className="bg-white rounded-[28px] border border-[#A09048]/30 p-6 sm:p-8 shadow-xs space-y-4">
                    <div className="flex items-center gap-2">
                      <Activity size={18} className="text-[#889028]" />
                      <h2 className="font-spartan font-black uppercase text-xl text-[#242E05]">
                        Aktivitätsprotokoll<span className="text-[#A09048]">.</span>
                      </h2>
                    </div>
                    {auditLog.length === 0 ? (
                      <p className="text-xs text-[#585828]">
                        Noch keine Aktivitäten protokolliert.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#A09048]/20 max-h-72 overflow-y-auto">
                        {auditLog.slice(0, 15).map((entry, idx) => (
                          <div
                            key={`${entry.timestamp}-${idx}`}
                            className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-full bg-[#F4F2E6] border border-[#A09048]/35 font-bold text-[#384808]">
                                {entry.action}
                              </span>
                              <span className="text-[#585828]">
                                {entry.details && Object.keys(entry.details).length > 0
                                  ? Object.entries(entry.details)
                                      .map(([k, v]) => `${k}: ${v}`)
                                      .join(' · ')
                                  : '—'}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#585828]/80">
                              {entry.timestamp?.replace('T', ' ').slice(0, 16)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 2. ANFRAGEN INBOX */}
              {activeTab === 'requests' && (
                <div className="bg-white rounded-[24px] border border-[#A09048]/30 p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-spartan text-2xl font-black text-[#384808]">
                      Anfragen-Posteingang
                    </h2>
                    <a
                      href="/api/admin/requests/export"
                      className="tech-cta-ghost"
                    >
                      <Download size={16} />
                      <span>CSV-Export</span>
                    </a>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#889028]"
                      />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Nach Name, E-Mail oder Tarif suchen..."
                        className="w-full rounded-xl border border-[#A09048]/40 pl-9 pr-3 py-2 text-sm text-[#384808]"
                      />
                    </div>
                    <select
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value)
                      }
                      className="rounded-xl border border-[#A09048]/40 px-3 py-2 text-sm text-[#384808]"
                    >
                      <option value="all">Alle Status</option>
                      <option value="neu">Neu</option>
                      <option value="in_bearbeitung">In Bearbeitung</option>
                      <option value="erledigt">Erledigt</option>
                    </select>
                  </div>

                  {filteredRequests.length === 0 ? (
                    <p className="text-sm text-[#585828] py-8 text-center">
                      Keine passenden Anfragen vorhanden.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {filteredRequests.map((req) => (
                        <div
                          key={req.id}
                          className="rounded-2xl border border-[#A09048]/30 bg-[#F4F2E6]/40 p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <span className="text-xs font-bold text-[#889028]">
                                {req.createdAt} · {req.id}
                              </span>
                              <h3 className="font-spartan font-black text-lg text-[#384808]">
                                {req.name}{' '}
                                {req.firma ? `(${req.firma})` : ''}
                              </h3>
                              <p className="text-xs text-[#585828]">
                                {req.email}
                                {req.telefon ? ` · ${req.telefon}` : ''}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <span
                                title={
                                  req.emailSent
                                    ? 'E-Mail versendet'
                                    : req.emailError || 'SMTP-Simulation / nicht versendet'
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                  req.emailSent
                                    ? 'bg-[#F4F2E6] border-[#889028]/40 text-[#384808]'
                                    : 'bg-amber-50 border-amber-300 text-amber-800'
                                }`}
                              >
                                {req.emailSent ? (
                                  <>
                                    <MailCheck size={12} className="text-[#889028]" />
                                    <span>E-Mail OK</span>
                                  </>
                                ) : (
                                  <>
                                    <MailWarning size={12} />
                                    <span>Log / Ausstehend</span>
                                  </>
                                )}
                              </span>
                              <select
                                value={req.status}
                                onChange={(e) =>
                                  handleRequestUpdate(req.id, {
                                    status: e.target.value,
                                  })
                                }
                                className="rounded-xl border border-[#A09048]/40 bg-white px-3 py-1.5 text-xs font-bold text-[#384808] focus:outline-none focus:border-[#384808]"
                              >
                                <option value="neu">Neu</option>
                                <option value="in_bearbeitung">
                                  In Bearbeitung
                                </option>
                                <option value="erledigt">Erledigt</option>
                              </select>
                              <button
                                onClick={() => handleRequestDelete(req.id)}
                                className="p-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                                title="Löschen"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-xl bg-white p-3 text-xs border border-[#A09048]/20">
                            <div>
                              <span className="block text-[10px] text-[#585828]">
                                Tarif
                              </span>
                              <strong className="text-[#384808]">
                                {req.chosenPlan}
                              </strong>
                            </div>
                            <div>
                              <span className="block text-[10px] text-[#585828]">
                                Fahrzeug
                              </span>
                              <strong className="text-[#384808]">
                                {req.vehicleType === 'wohnmobil'
                                  ? 'Wohnmobil'
                                  : 'Wohnwagen'}
                              </strong>
                            </div>
                            <div>
                              <span className="block text-[10px] text-[#585828]">
                                Neupreis ohne MwSt (V)
                              </span>
                              <strong className="text-[#384808]">
                                {formatEuroIntDE(req.kaufpreis)} (
                                {formatEuroIntDE(req.roundedValue)})
                              </strong>
                            </div>
                            <div>
                              <span className="block text-[10px] text-[#585828]">
                                Baujahr / Fahrzeugalter
                              </span>
                              <strong className="text-[#384808]">
                                {req.baujahr} ({req.vehicleAge} J.)
                              </strong>
                            </div>
                            <div>
                              <span className="block text-[10px] text-[#585828]">
                                Preis
                              </span>
                              <strong className="text-[#384808]">
                                {req.calculatedPrice !== null
                                  ? formatEuroDE(req.calculatedPrice)
                                  : req.priceStatusText || 'Auf Anfrage'}
                              </strong>
                            </div>
                            <div>
                              <span className="block text-[10px] text-[#585828]">
                                Zusatzbaustein
                              </span>
                              <strong className="text-[#384808]">
                                {req.veruntreuung
                                  ? `Veruntreuung +${formatEuroDE(req.veruntreuungPrice)}`
                                  : '-'}
                              </strong>
                            </div>
                          </div>

                          {req.sonderzubehoer && (
                            <p className="text-xs text-[#585828] bg-white rounded-xl p-2.5 border border-[#A09048]/15">
                              <strong>Fest eingebautes Sonderzubehör:</strong>{' '}
                              {req.sonderzubehoer}
                            </p>
                          )}

                          {req.nachricht && (
                            <p className="text-xs text-[#585828] bg-white rounded-xl p-2.5 border border-[#A09048]/15">
                              <strong>Nachricht:</strong> {req.nachricht}
                            </p>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              defaultValue={req.notes}
                              placeholder="Interne Notiz hinzufügen..."
                              onBlur={(e) => {
                                if (e.target.value !== req.notes) {
                                  handleRequestUpdate(req.id, {
                                    notes: e.target.value,
                                  });
                                }
                              }}
                              className="flex-1 rounded-xl border border-[#A09048]/30 bg-white px-3 py-1.5 text-xs text-[#384808]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 3. CONTENT MANAGEMENT (matching cvb-office live homepage preview + slide-out drawer) */}
              {activeTab === 'sections' && (
                <div className="w-full flex-1 flex flex-col relative">
                  {/* Full Continuous Real Homepage View */}
                  <div className="w-full bg-white relative">
                    {sections.map((sec) => {
                      let previewComponent = null;
                      if (sec.id === 'hero') {
                        previewComponent = <HeroSection section={sec} />;
                      } else if (sec.id === 'intro') {
                        previewComponent = <BesserVermietenSection section={sec} />;
                      } else if (sec.id === 'plans') {
                        previewComponent = (
                          <PlanOverviewSection config={insuranceConfig} section={sec} />
                        );
                      } else if (sec.id === 'comparison') {
                        previewComponent = (
                          <ComparisonTableSection section={sec} config={insuranceConfig} />
                        );
                      } else if (sec.id === 'calculator') {
                        previewComponent = (
                          <CalculatorSection section={sec} config={insuranceConfig} />
                        );
                      } else if (sec.id === 'trust') {
                        previewComponent = <TrustSection section={sec} />;
                      } else if (sec.id === 'app') {
                        previewComponent = <AppSection section={sec} />;
                      } else if (sec.id === 'faq') {
                        previewComponent = (
                          <FaqSection
                            faqs={faqs}
                            contactEmail={settings?.contactEmail}
                            section={sec}
                          />
                        );
                      } else if (sec.id === 'contact') {
                        previewComponent = (
                          <ContactSection section={sec} settings={settings} />
                        );
                      }

                      return (
                        <div
                          key={sec.id}
                          id={`preview-sec-${sec.id}`}
                          className={`relative group transition-all ${
                            sec.visible === false ? 'opacity-45 grayscale-[30%]' : ''
                          }`}
                        >
                          {/* Floating Edit Button matching cvb-office */}
                          <div className="absolute top-4 right-4 sm:top-5 sm:right-8 z-40 flex items-center gap-2 pointer-events-auto">
                            {sec.visible === false && (
                              <span className="px-2.5 py-1 rounded-full bg-red-600 text-white font-spartan font-bold text-[10px] uppercase tracking-wider shadow">
                                Ausgeblendet
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingSectionId(sec.id)}
                              className="inline-flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full bg-[#242E05]/95 hover:bg-[#384808] text-white hover:text-[#F4F2E6] border border-[#A09048] shadow-2xl backdrop-blur-md font-spartan font-black text-[11px] sm:text-xs uppercase tracking-wider transition-all duration-200 hover:scale-105 cursor-pointer"
                              title={`${sec.label} bearbeiten`}
                            >
                              <span className="w-5 h-5 rounded-full bg-[#889028] text-white flex items-center justify-center shrink-0 shadow-xs">
                                <FileEdit size={11} strokeWidth={2.5} />
                              </span>
                              <span>Bearbeiten</span>
                            </button>
                          </div>

                          <div className="relative z-0">{previewComponent}</div>
                        </div>
                      );
                    })}
                    <Footer settings={settings} />
                  </div>

                  {/* Slide-out Edit Drawer matching cvb-office */}
                  {editingSectionId && (() => {
                    const idx = sections.findIndex((s) => s.id === editingSectionId);
                    const sec = sections[idx];
                    if (!sec) return null;
                    const fields = fieldsFor(sec.id);
                    return (
                      <div
                        onClick={(e) => {
                          if (e.target === e.currentTarget) setEditingSectionId(null);
                        }}
                        className="fixed inset-0 z-[70] flex justify-end bg-black/50 backdrop-blur-xs"
                      >
                        <div className="w-full max-w-2xl bg-[#F4F2E6] h-full shadow-2xl flex flex-col border-l-2 border-[#A09048]">
                          {/* Drawer Header */}
                          <div className="p-6 bg-[#242E05] text-white flex items-center justify-between border-b border-[#A09048]/30">
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <span className="w-5 h-5 rounded-full bg-[#889028] text-white flex items-center justify-center shrink-0 shadow-xs">
                                  <FileEdit size={12} strokeWidth={2.5} />
                                </span>
                                <span className="font-spartan font-black text-xs uppercase tracking-wider text-[#A09048]">
                                  SEKTION BEARBEITEN
                                </span>
                              </div>
                              <h3 className="font-spartan font-black text-xl uppercase tracking-tight text-white">
                                {sec.label}
                              </h3>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  await saveSections();
                                  if (sec.id === 'calculator' || sec.id === 'plans') {
                                    await saveInsuranceConfig();
                                  }
                                  if (sec.id === 'faq') {
                                    await saveFaqs();
                                  }
                                  setEditingSectionId(null);
                                }}
                                className="px-3.5 py-1.5 bg-[#A09048] hover:bg-[#8D7F3E] text-[#172002] rounded-xl text-xs font-spartan font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
                                title="Änderungen jetzt speichern"
                              >
                                <Check size={13} strokeWidth={3} />
                                <span>Aktualisieren</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSectionId(null)}
                                className="p-2 text-stone-400 hover:text-white rounded-xl transition-colors cursor-pointer"
                              >
                                <X size={20} />
                              </button>
                            </div>
                          </div>

                          {/* Drawer Form Body */}
                          <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-5">
                            {/* Order & Visibility (Hero stays fixed at top; Footer fixed at bottom) */}
                            {sec.id !== 'hero' && (
                              <div className="p-4 bg-white rounded-2xl border border-[#A09048]/30 flex flex-wrap items-center justify-between gap-3">
                                <span className="font-spartan font-bold text-xs uppercase tracking-wider text-[#384808]">
                                  Position #{idx + 1} · Sichtbarkeit
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => moveSection(idx, -1)}
                                    disabled={idx === 0 || (idx === 1 && sections[0]?.id === 'hero')}
                                    className="p-1.5 rounded-lg border border-[#A09048]/30 bg-white text-[#384808] disabled:opacity-40 cursor-pointer"
                                    title="Nach oben"
                                  >
                                    <ArrowUp size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => moveSection(idx, 1)}
                                    disabled={idx === sections.length - 1}
                                    className="p-1.5 rounded-lg border border-[#A09048]/30 bg-white text-[#384808] disabled:opacity-40 cursor-pointer"
                                    title="Nach unten"
                                  >
                                    <ArrowDown size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSections((prev) =>
                                        prev.map((s, i) =>
                                          i === idx ? { ...s, visible: !s.visible } : s
                                        )
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                      sec.visible
                                        ? 'bg-[#889028] text-white'
                                        : 'bg-[#F4F2E6] text-[#585828] border border-[#A09048]/35'
                                    }`}
                                  >
                                    {sec.visible ? (
                                      <>
                                        <Eye size={14} />
                                        <span>Sichtbar</span>
                                      </>
                                    ) : (
                                      <>
                                        <EyeOff size={14} />
                                        <span>Ausgeblendet</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Texts */}
                            <div className="p-5 bg-white rounded-2xl border border-[#A09048]/30 space-y-4">
                              <div>
                                <label className="block font-spartan font-bold text-xs uppercase tracking-wider text-[#242E05] mb-1.5">
                                  Badge-Text
                                </label>
                                <input
                                  type="text"
                                  value={sec.badge || ''}
                                  onChange={(e) =>
                                    setSections((prev) =>
                                      prev.map((s, i) =>
                                        i === idx ? { ...s, badge: e.target.value } : s
                                      )
                                    )
                                  }
                                  className="w-full px-4 py-2.5 rounded-xl border border-[#A09048]/35 text-sm text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                />
                              </div>

                              <div>
                                <label className="block font-spartan font-bold text-xs uppercase tracking-wider text-[#242E05] mb-1.5">
                                  Überschrift
                                </label>
                                <input
                                  type="text"
                                  value={sec.title || ''}
                                  onChange={(e) =>
                                    setSections((prev) =>
                                      prev.map((s, i) =>
                                        i === idx ? { ...s, title: e.target.value } : s
                                      )
                                    )
                                  }
                                  className="w-full px-4 py-2.5 rounded-xl border border-[#A09048]/35 text-sm font-bold text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                />
                              </div>

                              {fields.accent && (
                                <div>
                                  <label className="block font-spartan font-bold text-xs uppercase tracking-wider text-[#242E05] mb-1.5">
                                    Akzent-Wort (grün hervorgehoben)
                                  </label>
                                  <input
                                    type="text"
                                    value={sec.accentWord || ''}
                                    onChange={(e) =>
                                      setSections((prev) =>
                                        prev.map((s, i) =>
                                          i === idx ? { ...s, accentWord: e.target.value } : s
                                        )
                                      )
                                    }
                                    className="w-full px-4 py-2.5 rounded-xl border border-[#A09048]/35 text-sm font-bold text-[#889028] bg-white focus:outline-none focus:border-[#384808]"
                                  />
                                </div>
                              )}

                              {fields.subtitle && (
                                <div>
                                  <label className="block font-spartan font-bold text-xs uppercase tracking-wider text-[#242E05] mb-1.5">
                                    Untertitel
                                  </label>
                                  <textarea
                                    rows={3}
                                    value={sec.subtitle || ''}
                                    onChange={(e) =>
                                      setSections((prev) =>
                                        prev.map((s, i) =>
                                          i === idx ? { ...s, subtitle: e.target.value } : s
                                        )
                                      )
                                    }
                                    className="w-full px-4 py-2.5 rounded-xl border border-[#A09048]/35 text-sm text-[#585828] bg-white focus:outline-none focus:border-[#384808]"
                                  />
                                </div>
                              )}

                              {fields.body && (
                                <div>
                                  <label className="block font-spartan font-bold text-xs uppercase tracking-wider text-[#242E05] mb-1.5">
                                    Fließtext
                                  </label>
                                  <textarea
                                    rows={4}
                                    value={sec.body || ''}
                                    onChange={(e) =>
                                      setSections((prev) =>
                                        prev.map((s, i) =>
                                          i === idx ? { ...s, body: e.target.value } : s
                                        )
                                      )
                                    }
                                    className="w-full px-4 py-2.5 rounded-xl border border-[#A09048]/35 text-sm text-[#585828] bg-white focus:outline-none focus:border-[#384808]"
                                  />
                                </div>
                              )}

                              {fields.cta && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div>
                                    <label className="block font-spartan font-bold text-xs uppercase tracking-wider text-[#242E05] mb-1.5">
                                      Primärer Button
                                    </label>
                                    <input
                                      type="text"
                                      value={sec.ctaText || ''}
                                      onChange={(e) =>
                                        setSections((prev) =>
                                          prev.map((s, i) =>
                                            i === idx ? { ...s, ctaText: e.target.value } : s
                                          )
                                        )
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-sm text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                    />
                                  </div>
                                  <div>
                                    <label className="block font-spartan font-bold text-xs uppercase tracking-wider text-[#242E05] mb-1.5">
                                      Sekundärer Button
                                    </label>
                                    <input
                                      type="text"
                                      value={sec.secondaryCtaText || ''}
                                      onChange={(e) =>
                                        setSections((prev) =>
                                          prev.map((s, i) =>
                                            i === idx
                                              ? { ...s, secondaryCtaText: e.target.value }
                                              : s
                                          )
                                        )
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-sm text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                    />
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Image Editor (only sections that actually render a section image) */}
                            {fields.image && (
                              <div className="p-5 bg-white rounded-2xl border border-[#A09048]/30 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 font-spartan font-bold text-xs uppercase tracking-wider text-[#242E05]">
                                    <ImageIcon size={14} className="text-[#889028]" />
                                    <span>Sektionsbild</span>
                                  </span>
                                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#384808] hover:bg-[#242E05] text-white text-xs font-bold cursor-pointer transition-colors">
                                    <Upload size={13} />
                                    <span>
                                      {uploadingSectionId === sec.id
                                        ? 'Lädt hoch...'
                                        : 'Bild hochladen'}
                                    </span>
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp,image/svg+xml"
                                      className="hidden"
                                      disabled={uploadingSectionId === sec.id}
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) handleSectionImageUpload(idx, sec.id, f);
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                </div>

                                {sec.image && (
                                  <div className="rounded-xl overflow-hidden border border-[#A09048]/30 bg-[#F4F2E6] aspect-video">
                                    <img
                                      src={sec.image}
                                      alt={sec.imageAlt || sec.label}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                )}

                                <input
                                  type="text"
                                  value={sec.image || ''}
                                  onChange={(e) =>
                                    setSections((prev) =>
                                      prev.map((s, i) =>
                                        i === idx ? { ...s, image: e.target.value } : s
                                      )
                                    )
                                  }
                                  placeholder="Bild-Pfad oder URL..."
                                  className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-xs text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                />

                                {availableImages.length > 0 && (
                                  <select
                                    value={availableImages.includes(sec.image) ? sec.image : ''}
                                    onChange={(e) => {
                                      if (!e.target.value) return;
                                      setSections((prev) =>
                                        prev.map((s, i) =>
                                          i === idx ? { ...s, image: e.target.value } : s
                                        )
                                      );
                                    }}
                                    className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-xs text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                  >
                                    <option value="">— Aus Mediathek wählen —</option>
                                    {availableImages.map((imgUrl) => (
                                      <option key={imgUrl} value={imgUrl}>
                                        {imgUrl}
                                      </option>
                                    ))}
                                  </select>
                                )}

                                <input
                                  type="text"
                                  value={sec.imageAlt || ''}
                                  onChange={(e) =>
                                    setSections((prev) =>
                                      prev.map((s, i) =>
                                        i === idx ? { ...s, imageAlt: e.target.value } : s
                                      )
                                    )
                                  }
                                  placeholder="Bild Alt-Text (SEO)"
                                  className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-xs text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                />
                              </div>
                            )}

              {/* 4. PREISE & TARIFREGELN */}
              {(sec.id === 'calculator' || sec.id === 'plans') && insuranceConfig && (
                <div className="bg-white rounded-2xl border border-[#A09048]/30 p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-spartan text-2xl font-black text-[#384808]">
                        Preise, Parameter &amp; Tarif-Vorteile
                      </h2>
                      <p className="text-xs text-[#585828]">
                        Alle Werte des Live-Rechners stammen direkt aus dieser
                        Konfiguration.
                      </p>
                    </div>
                    <button
                      onClick={saveInsuranceConfig}
                      className="tech-cta-primary"
                    >
                      <Save size={16} />
                      <span>Tarife speichern</span>
                    </button>
                  </div>

                  {/* Global Calculator & Wohnwagen Toggle */}
                  <div className="rounded-2xl border border-[#A09048]/30 bg-[#F4F2E6]/40 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-spartan font-black text-lg text-[#384808]">
                        Allgemeine Rechner-Einstellungen
                      </h3>
                      <label className="inline-flex items-center gap-2.5 cursor-pointer bg-white px-4 py-2 rounded-xl border border-[#A09048]/35 text-xs font-bold text-[#384808]">
                        <input
                          type="checkbox"
                          checked={Boolean(insuranceConfig.wohnwagenActive)}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              wohnwagenActive: e.target.checked,
                            })
                          }
                          className="h-4 w-4 accent-[#384808]"
                        />
                        <span>Wohnwagen-Preise aktiv</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          Hinweistext unter Kaufpreis-Feld
                        </span>
                        <textarea
                          rows={2}
                          value={insuranceConfig.priceHintText || ''}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              priceHintText: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border bg-white p-2.5 text-xs"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          Fußzeile unter den Tarifen
                        </span>
                        <textarea
                          rows={2}
                          value={insuranceConfig.priceFootnote || ''}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              priceFootnote: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border bg-white p-2.5 text-xs"
                        />
                      </label>
                    </div>
                  </div>

                  {/* CVB-Basic */}
                  {basicCfg && (
                    <div className="rounded-2xl border border-[#A09048]/30 bg-[#F4F2E6]/40 p-5 space-y-4">
                      <h3 className="font-spartan font-black text-lg text-[#384808]">
                        CVB-Basic (1–4 Fahrzeuge)
                      </h3>

                      <label className="flex items-start gap-2 text-xs text-[#384808]">
                        <input
                          type="checkbox"
                          checked={basicCfg.roundToThousand !== false}
                          onChange={(e) => setBasic({ roundToThousand: e.target.checked })}
                          className="mt-0.5 h-4 w-4 accent-[#384808]"
                        />
                        <span>
                          <strong>Auf volle 1.000 € aufgerundet rechnen</strong> — wie die
                          anderen Tarife. Ohne Haken werden die 3 % und die Staffeln vom
                          eingegebenen Betrag gerechnet.
                        </span>
                      </label>

                      <label className="block space-y-1 text-xs">
                        <span className="font-bold text-[#384808]">
                          Startpreis in der Vergleichstabelle (€ / Monat)
                        </span>
                        <input
                          type="number"
                          step="1"
                          value={basicCfg.tableMonthlyFrom ?? 0}
                          onChange={(e) =>
                            setBasic({ tableMonthlyFrom: Number(e.target.value) })
                          }
                          className="w-full max-w-[220px] rounded-xl border bg-white px-3 py-2"
                        />
                        <span className="block text-[11px] text-[#585828]">
                          Nur die Anzeige „ab … €“ in der Tabellenspalte. Der Rechner
                          rechnet weiter mit Grundbetrag und Prozentsatz.
                        </span>
                      </label>

                      <p className="font-bold text-xs uppercase tracking-wider text-[#889028]">
                        Wohnmobil
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        {[
                          ['Grundbetrag (€)', 'baseFixed'],
                          ['Prozent vom Wert (%)', 'percentOfValue'],
                          ['Max. Wert (€)', 'maxV'],
                          ['SB Vollkasko (€)', 'deductibleVK'],
                          ['SB Teilkasko (€)', 'deductibleTK'],
                          ['Höhere SB ab Wert (€)', 'higherDeductibleFromV'],
                          ['Höhere SB VK (€)', 'higherDeductibleVK'],
                          ['Höhere SB TK (€)', 'higherDeductibleTK'],
                        ].map(([label, key]) => (
                          <label key={key} className="space-y-1">
                            <span className="font-bold text-[#384808]">{label}</span>
                            <input
                              type="number"
                              step="0.01"
                              value={basicCfg.wohnmobil?.[key] ?? 0}
                              onChange={(e) =>
                                setBasicVehicle('wohnmobil', { [key]: Number(e.target.value) })
                              }
                              className="w-full rounded-xl border bg-white px-3 py-2"
                            />
                          </label>
                        ))}
                      </div>

                      <p className="font-bold text-xs uppercase tracking-wider text-[#889028]">
                        Wohnwagen (Festpreis)
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        {[
                          ['Haftpflicht (€)', 'haftpflichtPrice'],
                          ['Voll-/Teilkasko (€)', 'kaskoPrice'],
                          ['Max. Alter (Jahre)', 'maxAgeYears'],
                          ['Max. Wert (€)', 'maxV'],
                          ['SB Vollkasko (€)', 'deductibleVK'],
                          ['SB Teilkasko (€)', 'deductibleTK'],
                        ].map(([label, key]) => (
                          <label key={key} className="space-y-1">
                            <span className="font-bold text-[#384808]">{label}</span>
                            <input
                              type="number"
                              step="0.01"
                              value={basicCfg.wohnwagen?.[key] ?? 0}
                              onChange={(e) =>
                                setBasicVehicle('wohnwagen', { [key]: Number(e.target.value) })
                              }
                              className="w-full rounded-xl border bg-white px-3 py-2"
                            />
                          </label>
                        ))}
                      </div>
                      <p className="text-[11px] text-[#585828]">
                        Jahresbeitrag Wohnwagen:{' '}
                        <strong className="text-[#384808]">
                          {formatEuroDE(
                            (Number(basicCfg.wohnwagen?.haftpflichtPrice) || 0) +
                              (Number(basicCfg.wohnwagen?.kaskoPrice) || 0)
                          )}
                        </strong>
                      </p>

                      <p className="font-bold text-xs uppercase tracking-wider text-[#889028]">
                        Veruntreuung (optionaler Zusatzbaustein)
                      </p>
                      {['wohnmobil', 'wohnwagen'].map((vehicle) => (
                        <div key={vehicle} className="space-y-2">
                          <span className="text-xs font-bold text-[#384808]">
                            {vehicle === 'wohnmobil' ? 'Wohnmobil' : 'Wohnwagen'}
                          </span>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                            {(basicCfg[vehicle]?.veruntreuungSteps || []).map((step, idx) => (
                              <label key={idx} className="space-y-1">
                                <span className="font-bold text-[#384808]">
                                  bis {formatEuroIntDE(step.maxV)}
                                </span>
                                <input
                                  type="number"
                                  step="0.01"
                                  value={step.price}
                                  onChange={(e) =>
                                    setBasicStep(vehicle, idx, {
                                      price: Number(e.target.value),
                                    })
                                  }
                                  className="w-full rounded-xl border bg-white px-3 py-2"
                                />
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                      <p className="text-[11px] text-[#585828]">
                        Oberhalb der letzten Staffel wird der Zusatzbaustein nicht angeboten.
                      </p>
                    </div>
                  )}

                  {/* CVB-Plus */}
                  <div className="rounded-2xl border border-[#A09048]/30 bg-[#F4F2E6]/40 p-5 space-y-4">
                    <h3 className="font-spartan font-black text-lg text-[#384808]">
                      CVB-Plus
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          SB Vollkasko (€)
                        </span>
                        <input
                          type="number"
                          value={insuranceConfig.cvbPlus.deductibleVK}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPlus: {
                                ...insuranceConfig.cvbPlus,
                                deductibleVK: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          SB Teilkasko (€)
                        </span>
                        <input
                          type="number"
                          value={insuranceConfig.cvbPlus.deductibleTK}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPlus: {
                                ...insuranceConfig.cvbPlus,
                                deductibleTK: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                      </label>
                    </div>

                    <div className="pt-2 border-t border-[#A09048]/20">
                      <p className="text-xs font-black text-[#384808] mb-2">
                        Mindest-Fahrzeugwerte (0 = keine Untergrenze)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs mb-4">
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">Wohnmobil Min V (€)</span>
                        <input
                          type="number"
                          step="1000"
                          min="0"
                          value={insuranceConfig.cvbPlus.wohnmobil.minV ?? 0}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPlus: {
                                ...insuranceConfig.cvbPlus,
                                wohnmobil: {
                                  ...insuranceConfig.cvbPlus.wohnmobil,
                                  minV: Number(e.target.value),
                                },
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                        <span className="block text-[10px] text-[#585828]">Darunter: „Preis auf Anfrage“</span>
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">Wohnwagen Min V (€)</span>
                        <input
                          type="number"
                          step="1000"
                          min="0"
                          value={insuranceConfig.cvbPlus.wohnwagen.minV ?? 0}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPlus: {
                                ...insuranceConfig.cvbPlus,
                                wohnwagen: {
                                  ...insuranceConfig.cvbPlus.wohnwagen,
                                  minV: Number(e.target.value),
                                },
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                        <span className="block text-[10px] text-[#585828]">Darunter: „Preis auf Anfrage“</span>
                      </label>
                      </div>
                      <p className="text-xs font-black text-[#384808] mb-2">
                        Wohnmobil Preisstufen (bis Wert V € / Jahrespreis €)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        {insuranceConfig.cvbPlus.wohnmobil.steps.map((step, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-xl bg-white border border-[#A09048]/25 grid grid-cols-2 gap-2"
                          >
                            <label className="space-y-1">
                              <span>Stufe {idx + 1} bis V (€)</span>
                              <input
                                type="number"
                                step="1000"
                                value={step.maxV}
                                onChange={(e) => {
                                  const nextSteps =
                                    insuranceConfig.cvbPlus.wohnmobil.steps.map(
                                      (s, i) =>
                                        i === idx
                                          ? { ...s, maxV: Number(e.target.value) }
                                          : s
                                    );
                                  setInsuranceConfig({
                                    ...insuranceConfig,
                                    cvbPlus: {
                                      ...insuranceConfig.cvbPlus,
                                      wohnmobil: {
                                        ...insuranceConfig.cvbPlus.wohnmobil,
                                        steps: nextSteps,
                                      },
                                    },
                                  });
                                }}
                                className="w-full rounded-lg border px-2.5 py-1.5"
                              />
                            </label>
                            <label className="space-y-1">
                              <span>Preis (€)</span>
                              <input
                                type="number"
                                step="0.01"
                                value={step.price}
                                onChange={(e) => {
                                  const nextSteps =
                                    insuranceConfig.cvbPlus.wohnmobil.steps.map(
                                      (s, i) =>
                                        i === idx
                                          ? { ...s, price: Number(e.target.value) }
                                          : s
                                    );
                                  setInsuranceConfig({
                                    ...insuranceConfig,
                                    cvbPlus: {
                                      ...insuranceConfig.cvbPlus,
                                      wohnmobil: {
                                        ...insuranceConfig.cvbPlus.wohnmobil,
                                        steps: nextSteps,
                                      },
                                    },
                                  });
                                }}
                                className="w-full rounded-lg border px-2.5 py-1.5"
                              />
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#A09048]/20">
                      <p className="text-xs font-black text-[#384808] mb-2">
                        Wohnwagen Preisstufen (wenn aktiv)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        {insuranceConfig.cvbPlus.wohnwagen.steps.map((step, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-xl bg-white border border-[#A09048]/25 grid grid-cols-2 gap-2"
                          >
                            <label className="space-y-1">
                              <span>Stufe {idx + 1} bis V (€)</span>
                              <input
                                type="number"
                                step="1000"
                                value={step.maxV}
                                onChange={(e) => {
                                  const nextSteps =
                                    insuranceConfig.cvbPlus.wohnwagen.steps.map(
                                      (s, i) =>
                                        i === idx
                                          ? { ...s, maxV: Number(e.target.value) }
                                          : s
                                    );
                                  setInsuranceConfig({
                                    ...insuranceConfig,
                                    cvbPlus: {
                                      ...insuranceConfig.cvbPlus,
                                      wohnwagen: {
                                        ...insuranceConfig.cvbPlus.wohnwagen,
                                        steps: nextSteps,
                                      },
                                    },
                                  });
                                }}
                                className="w-full rounded-lg border px-2.5 py-1.5"
                              />
                            </label>
                            <label className="space-y-1">
                              <span>Preis (€)</span>
                              <input
                                type="number"
                                step="0.01"
                                value={step.price}
                                onChange={(e) => {
                                  const nextSteps =
                                    insuranceConfig.cvbPlus.wohnwagen.steps.map(
                                      (s, i) =>
                                        i === idx
                                          ? { ...s, price: Number(e.target.value) }
                                          : s
                                    );
                                  setInsuranceConfig({
                                    ...insuranceConfig,
                                    cvbPlus: {
                                      ...insuranceConfig.cvbPlus,
                                      wohnwagen: {
                                        ...insuranceConfig.cvbPlus.wohnwagen,
                                        steps: nextSteps,
                                      },
                                    },
                                  });
                                }}
                                className="w-full rounded-lg border px-2.5 py-1.5"
                              />
                            </label>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-bold text-[#384808] mb-1">
                        Leistungs-Stichpunkte (eine Zeile pro Punkt)
                      </span>
                      <textarea
                        rows={4}
                        value={insuranceConfig.cvbPlus.benefits.join('\n')}
                        onChange={(e) =>
                          setInsuranceConfig({
                            ...insuranceConfig,
                            cvbPlus: {
                              ...insuranceConfig.cvbPlus,
                              benefits: e.target.value
                                .split('\n')
                                .filter((l) => l.trim() !== ''),
                            },
                          })
                        }
                        className="w-full rounded-xl border bg-white p-2.5 text-xs"
                      />
                    </div>
                  </div>

                  {/* CVB-Premium */}
                  <div className="rounded-2xl border border-[#A09048]/30 bg-[#F4F2E6]/40 p-5 space-y-4">
                    <h3 className="font-spartan font-black text-lg text-[#384808]">
                      CVB-Premium
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          SB Vollkasko (€)
                        </span>
                        <input
                          type="number"
                          value={insuranceConfig.cvbPremium.deductibleVK}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPremium: {
                                ...insuranceConfig.cvbPremium,
                                deductibleVK: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          SB Teilkasko (€)
                        </span>
                        <input
                          type="number"
                          value={insuranceConfig.cvbPremium.deductibleTK}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPremium: {
                                ...insuranceConfig.cvbPremium,
                                deductibleTK: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">Wohnmobil Min V (€)</span>
                        <input
                          type="number"
                          step="1000"
                          min="0"
                          value={insuranceConfig.cvbPremium.wohnmobil.minV ?? 0}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPremium: {
                                ...insuranceConfig.cvbPremium,
                                wohnmobil: {
                                  ...insuranceConfig.cvbPremium.wohnmobil,
                                  minV: Number(e.target.value),
                                },
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                        <span className="block text-[10px] text-[#585828]">0 = keine Untergrenze</span>
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          Wohnmobil Max V (€)
                        </span>
                        <input
                          type="number"
                          step="1000"
                          value={insuranceConfig.cvbPremium.wohnmobil.maxV}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPremium: {
                                ...insuranceConfig.cvbPremium,
                                wohnmobil: {
                                  ...insuranceConfig.cvbPremium.wohnmobil,
                                  maxV: Number(e.target.value),
                                },
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          Wohnmobil Preis (€)
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          value={insuranceConfig.cvbPremium.wohnmobil.price}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPremium: {
                                ...insuranceConfig.cvbPremium,
                                wohnmobil: {
                                  ...insuranceConfig.cvbPremium.wohnmobil,
                                  price: Number(e.target.value),
                                },
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">Wohnwagen Min V (€)</span>
                        <input
                          type="number"
                          step="1000"
                          min="0"
                          value={insuranceConfig.cvbPremium.wohnwagen.minV ?? 0}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPremium: {
                                ...insuranceConfig.cvbPremium,
                                wohnwagen: {
                                  ...insuranceConfig.cvbPremium.wohnwagen,
                                  minV: Number(e.target.value),
                                },
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                        <span className="block text-[10px] text-[#585828]">0 = keine Untergrenze</span>
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          Wohnwagen Max V (€)
                        </span>
                        <input
                          type="number"
                          step="1000"
                          value={insuranceConfig.cvbPremium.wohnwagen.maxV}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPremium: {
                                ...insuranceConfig.cvbPremium,
                                wohnwagen: {
                                  ...insuranceConfig.cvbPremium.wohnwagen,
                                  maxV: Number(e.target.value),
                                },
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          Wohnwagen Preis (€)
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          value={insuranceConfig.cvbPremium.wohnwagen.price}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbPremium: {
                                ...insuranceConfig.cvbPremium,
                                wohnwagen: {
                                  ...insuranceConfig.cvbPremium.wohnwagen,
                                  price: Number(e.target.value),
                                },
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                      </label>
                    </div>
                    <div>
                      <span className="block text-xs font-bold text-[#384808] mb-1">
                        Leistungs-Stichpunkte (eine Zeile pro Punkt)
                      </span>
                      <textarea
                        rows={4}
                        value={insuranceConfig.cvbPremium.benefits.join('\n')}
                        onChange={(e) =>
                          setInsuranceConfig({
                            ...insuranceConfig,
                            cvbPremium: {
                              ...insuranceConfig.cvbPremium,
                              benefits: e.target.value
                                .split('\n')
                                .filter((l) => l.trim() !== ''),
                            },
                          })
                        }
                        className="w-full rounded-xl border bg-white p-2.5 text-xs"
                      />
                    </div>
                  </div>

                  {/* CVB-Flex */}
                  <div className="rounded-2xl border border-[#A09048]/30 bg-[#F4F2E6]/40 p-5 space-y-4">
                    <h3 className="font-spartan font-black text-lg text-[#384808]">
                      CVB-Flex (Formel-Parameter 2027)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          Max. Kasko-Alter (Jahre)
                        </span>
                        <input
                          type="number"
                          value={insuranceConfig.cvbFlex.maxKaskoAge}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbFlex: {
                                ...insuranceConfig.cvbFlex,
                                maxKaskoAge: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          Label &gt;10 Jahre
                        </span>
                        <input
                          type="text"
                          value={insuranceConfig.cvbFlex.liabilityOnlyLabel || ''}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbFlex: {
                                ...insuranceConfig.cvbFlex,
                                liabilityOnlyLabel: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2"
                        />
                      </label>
                    </div>

                    {/* Flex Wohnmobil */}
                    <div className="pt-2 border-t border-[#A09048]/20">
                      <p className="text-xs font-black text-[#384808] mb-2">
                        Wohnmobil-Formel: (Basis + max(V, MinV) × Satz/1000 × Faktor1) × Faktor2
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <label className="space-y-1">
                          <span>SB Vollkasko (€)</span>
                          <input
                            type="number"
                            value={insuranceConfig.cvbFlex.wohnmobil.deductibleVK}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnmobil: {
                                    ...insuranceConfig.cvbFlex.wohnmobil,
                                    deductibleVK: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>SB Teilkasko (€)</span>
                          <input
                            type="number"
                            value={insuranceConfig.cvbFlex.wohnmobil.deductibleTK}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnmobil: {
                                    ...insuranceConfig.cvbFlex.wohnmobil,
                                    deductibleTK: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Basis-Festbetrag (€)</span>
                          <input
                            type="number"
                            step="0.01"
                            value={insuranceConfig.cvbFlex.wohnmobil.baseFixed}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnmobil: {
                                    ...insuranceConfig.cvbFlex.wohnmobil,
                                    baseFixed: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Satz pro 1.000 €</span>
                          <input
                            type="number"
                            step="0.001"
                            value={insuranceConfig.cvbFlex.wohnmobil.perThousandRate}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnmobil: {
                                    ...insuranceConfig.cvbFlex.wohnmobil,
                                    perThousandRate: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Faktor 1 (z. B. 1.15)</span>
                          <input
                            type="number"
                            step="0.01"
                            value={insuranceConfig.cvbFlex.wohnmobil.factor1}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnmobil: {
                                    ...insuranceConfig.cvbFlex.wohnmobil,
                                    factor1: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Faktor 2 (z. B. 1.1)</span>
                          <input
                            type="number"
                            step="0.01"
                            value={insuranceConfig.cvbFlex.wohnmobil.factor2}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnmobil: {
                                    ...insuranceConfig.cvbFlex.wohnmobil,
                                    factor2: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Min V (€)</span>
                          <input
                            type="number"
                            step="1000"
                            value={insuranceConfig.cvbFlex.wohnmobil.minV}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnmobil: {
                                    ...insuranceConfig.cvbFlex.wohnmobil,
                                    minV: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Min. versicherbarer Wert (€)</span>
                          <input
                            type="number"
                            step="1000"
                            min="0"
                            value={insuranceConfig.cvbFlex.wohnmobil.minInsurableV ?? 0}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnmobil: {
                                    ...insuranceConfig.cvbFlex.wohnmobil,
                                    minInsurableV: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                          <span className="block text-[10px] text-[#585828]">
                            0 = keine Untergrenze (nicht der Kasko-Mindestwert)
                          </span>
                        </label>
                        <label className="space-y-1">
                          <span>Max V (€)</span>
                          <input
                            type="number"
                            step="1000"
                            value={insuranceConfig.cvbFlex.wohnmobil.maxV}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnmobil: {
                                    ...insuranceConfig.cvbFlex.wohnmobil,
                                    maxV: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Nur Haftpflicht (€)</span>
                          <input
                            type="number"
                            step="0.01"
                            value={insuranceConfig.cvbFlex.wohnmobil.liabilityOnlyPrice}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnmobil: {
                                    ...insuranceConfig.cvbFlex.wohnmobil,
                                    liabilityOnlyPrice: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Flex Wohnwagen */}
                    <div className="pt-2 border-t border-[#A09048]/20">
                      <p className="text-xs font-black text-[#384808] mb-2">
                        Wohnwagen-Formel: (Basis + max(V, MinV) × Satz/1000 × Faktor1) × Faktor2
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <label className="space-y-1">
                          <span>SB Vollkasko (€)</span>
                          <input
                            type="number"
                            value={insuranceConfig.cvbFlex.wohnwagen.deductibleVK}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnwagen: {
                                    ...insuranceConfig.cvbFlex.wohnwagen,
                                    deductibleVK: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>SB Teilkasko (€)</span>
                          <input
                            type="number"
                            value={insuranceConfig.cvbFlex.wohnwagen.deductibleTK}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnwagen: {
                                    ...insuranceConfig.cvbFlex.wohnwagen,
                                    deductibleTK: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Basis-Festbetrag (€)</span>
                          <input
                            type="number"
                            step="0.01"
                            value={insuranceConfig.cvbFlex.wohnwagen.baseFixed}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnwagen: {
                                    ...insuranceConfig.cvbFlex.wohnwagen,
                                    baseFixed: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Satz pro 1.000 €</span>
                          <input
                            type="number"
                            step="0.001"
                            value={insuranceConfig.cvbFlex.wohnwagen.perThousandRate}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnwagen: {
                                    ...insuranceConfig.cvbFlex.wohnwagen,
                                    perThousandRate: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Faktor 1</span>
                          <input
                            type="number"
                            step="0.01"
                            value={insuranceConfig.cvbFlex.wohnwagen.factor1}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnwagen: {
                                    ...insuranceConfig.cvbFlex.wohnwagen,
                                    factor1: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Faktor 2</span>
                          <input
                            type="number"
                            step="0.01"
                            value={insuranceConfig.cvbFlex.wohnwagen.factor2}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnwagen: {
                                    ...insuranceConfig.cvbFlex.wohnwagen,
                                    factor2: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Min V (€)</span>
                          <input
                            type="number"
                            step="1000"
                            value={insuranceConfig.cvbFlex.wohnwagen.minV}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnwagen: {
                                    ...insuranceConfig.cvbFlex.wohnwagen,
                                    minV: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Min. versicherbarer Wert (€)</span>
                          <input
                            type="number"
                            step="1000"
                            min="0"
                            value={insuranceConfig.cvbFlex.wohnwagen.minInsurableV ?? 0}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnwagen: {
                                    ...insuranceConfig.cvbFlex.wohnwagen,
                                    minInsurableV: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                          <span className="block text-[10px] text-[#585828]">
                            0 = keine Untergrenze (nicht der Kasko-Mindestwert)
                          </span>
                        </label>
                        <label className="space-y-1">
                          <span>Max V (€)</span>
                          <input
                            type="number"
                            step="1000"
                            value={insuranceConfig.cvbFlex.wohnwagen.maxV}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnwagen: {
                                    ...insuranceConfig.cvbFlex.wohnwagen,
                                    maxV: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                        <label className="space-y-1">
                          <span>Nur Haftpflicht (€)</span>
                          <input
                            type="number"
                            step="0.01"
                            value={insuranceConfig.cvbFlex.wohnwagen.liabilityOnlyPrice}
                            onChange={(e) =>
                              setInsuranceConfig({
                                ...insuranceConfig,
                                cvbFlex: {
                                  ...insuranceConfig.cvbFlex,
                                  wohnwagen: {
                                    ...insuranceConfig.cvbFlex.wohnwagen,
                                    liabilityOnlyPrice: Number(e.target.value),
                                  },
                                },
                              })
                            }
                            className="w-full rounded-xl border bg-white px-3 py-1.5"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <span className="block text-xs font-bold text-[#384808] mb-1">
                          Leistungs-Stichpunkte Wohnmobil (eine Zeile pro Punkt)
                        </span>
                        <textarea
                          rows={5}
                          value={(insuranceConfig.cvbFlex.wohnmobil.benefits || []).join('\n')}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbFlex: {
                                ...insuranceConfig.cvbFlex,
                                wohnmobil: {
                                  ...insuranceConfig.cvbFlex.wohnmobil,
                                  benefits: e.target.value
                                    .split('\n')
                                    .filter((l) => l.trim() !== ''),
                                },
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white p-2.5 text-xs"
                        />
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-[#384808] mb-1">
                          Leistungs-Stichpunkte Wohnwagen (eine Zeile pro Punkt)
                        </span>
                        <textarea
                          rows={5}
                          value={(insuranceConfig.cvbFlex.wohnwagen.benefits || []).join('\n')}
                          onChange={(e) =>
                            setInsuranceConfig({
                              ...insuranceConfig,
                              cvbFlex: {
                                ...insuranceConfig.cvbFlex,
                                wohnwagen: {
                                  ...insuranceConfig.cvbFlex.wohnwagen,
                                  benefits: e.target.value
                                    .split('\n')
                                    .filter((l) => l.trim() !== ''),
                                },
                              },
                            })
                          }
                          className="w-full rounded-xl border bg-white p-2.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}


              {/* 5. FAQ */}
              {sec.id === 'faq' && (
                <div className="bg-white rounded-2xl border border-[#A09048]/30 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-spartan text-2xl font-black text-[#384808]">
                      Häufige Fragen (FAQ)
                    </h2>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFaqs((prev) => [
                            ...prev,
                            {
                              id: `faq-${Date.now()}`,
                              question: 'Neue Frage',
                              answer: 'Antwort hier eingeben...',
                              sortOrder: prev.length + 1,
                              visible: true,
                            },
                          ])
                        }
                        className="tech-cta-ghost"
                      >
                        <Plus size={16} />
                        <span>Frage hinzufügen</span>
                      </button>
                      <button onClick={saveFaqs} className="tech-cta-primary">
                        <Save size={16} />
                        <span>FAQs speichern</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {faqs.map((faq, idx) => (
                      <div
                        key={faq.id}
                        className="rounded-2xl border border-[#A09048]/30 bg-[#F4F2E6]/35 p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <input
                            type="text"
                            value={faq.question}
                            onChange={(e) =>
                              setFaqs((prev) =>
                                prev.map((f, i) =>
                                  i === idx
                                    ? { ...f, question: e.target.value }
                                    : f
                                )
                              )
                            }
                            className="flex-1 min-w-[200px] rounded-xl border border-[#A09048]/35 bg-white px-3 py-2 text-sm font-bold text-[#384808] focus:outline-none focus:border-[#384808]"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => moveFaq(idx, -1)}
                              disabled={idx === 0}
                              className="p-2 rounded-xl border border-[#A09048]/35 bg-white text-[#384808] disabled:opacity-40 cursor-pointer"
                              title="Nach oben"
                            >
                              <ArrowUp size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveFaq(idx, 1)}
                              disabled={idx === faqs.length - 1}
                              className="p-2 rounded-xl border border-[#A09048]/35 bg-white text-[#384808] disabled:opacity-40 cursor-pointer"
                              title="Nach unten"
                            >
                              <ArrowDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setFaqs((prev) =>
                                  prev.map((f, i) =>
                                    i === idx
                                      ? { ...f, visible: f.visible === false }
                                      : f
                                  )
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                                faq.visible !== false
                                  ? 'bg-[#889028] text-white'
                                  : 'bg-[#F4F2E6] text-[#585828] border border-[#A09048]/35'
                              }`}
                            >
                              {faq.visible !== false ? (
                                <>
                                  <Eye size={13} />
                                  <span>Sichtbar</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff size={13} />
                                  <span>Ausgeblendet</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setFaqs((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="p-2 rounded-xl border border-red-200 text-red-600 bg-white hover:bg-red-50 cursor-pointer"
                              title="Frage löschen"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                        <textarea
                          rows={2}
                          value={faq.answer}
                          onChange={(e) =>
                            setFaqs((prev) =>
                              prev.map((f, i) =>
                                i === idx ? { ...f, answer: e.target.value } : f
                              )
                            )
                          }
                          className="w-full rounded-xl border border-[#A09048]/35 bg-white px-3 py-2 text-xs text-[#585828] focus:outline-none focus:border-[#384808]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}


                            {/* App Section (trust) Karte & Store-Links */}
                            {sec.id === 'trust' && (
                              <div className="p-5 bg-white rounded-2xl border border-[#A09048]/30 space-y-4">
                                <span className="block font-spartan font-bold text-xs uppercase tracking-wider text-[#242E05]">
                                  CVB Vermieter-APP Karte &amp; Links
                                </span>
                                <div className="space-y-3">
                                  <div>
                                    <label className="block font-spartan font-bold text-[11px] uppercase tracking-wider text-[#384808] mb-1">
                                      App-Einleitung (Absatz 1)
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={
                                        sec.appLead1 !== undefined
                                          ? sec.appLead1
                                          : 'Wer mehr über den Caravan-Vermieter-Bund erfahren möchte kann sich die CVB Vermieter-App auf sein Smartphone laden.'
                                      }
                                      onChange={(e) =>
                                        setSections((prev) =>
                                          prev.map((s, i) =>
                                            i === idx ? { ...s, appLead1: e.target.value } : s
                                          )
                                        )
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-xs text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                    />
                                  </div>
                                  <div>
                                    <label className="block font-spartan font-bold text-[11px] uppercase tracking-wider text-[#384808] mb-1">
                                      App-Einleitung (Absatz 2 fett)
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={
                                        sec.appLead2 !== undefined
                                          ? sec.appLead2
                                          : 'Als CVB Kunde hat der Vermieter alle Informationen, jederzeit, griffbereit.'
                                      }
                                      onChange={(e) =>
                                        setSections((prev) =>
                                          prev.map((s, i) =>
                                            i === idx ? { ...s, appLead2: e.target.value } : s
                                          )
                                        )
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-xs text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                    />
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                      <label className="block font-spartan font-bold text-[11px] uppercase tracking-wider text-[#384808] mb-1">
                                        QR-Karten Überschrift
                                      </label>
                                      <input
                                        type="text"
                                        value={
                                          sec.appCardTitle !== undefined
                                            ? sec.appCardTitle
                                            : 'CVB - Vermieter APP'
                                        }
                                        onChange={(e) =>
                                          setSections((prev) =>
                                            prev.map((s, i) =>
                                              i === idx ? { ...s, appCardTitle: e.target.value } : s
                                            )
                                          )
                                        }
                                        className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-xs font-bold text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                      />
                                    </div>
                                    <div>
                                      <label className="block font-spartan font-bold text-[11px] uppercase tracking-wider text-[#384808] mb-1">
                                        Download-Button Text
                                      </label>
                                      <input
                                        type="text"
                                        value={
                                          sec.appDownloadText !== undefined
                                            ? sec.appDownloadText
                                            : 'APP Downloaden'
                                        }
                                        onChange={(e) =>
                                          setSections((prev) =>
                                            prev.map((s, i) =>
                                              i === idx ? { ...s, appDownloadText: e.target.value } : s
                                            )
                                          )
                                        }
                                        className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-xs text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                      />
                                    </div>
                                  </div>
                                  <div>
                                    <label className="block font-spartan font-bold text-[11px] uppercase tracking-wider text-[#384808] mb-1">
                                      QR-Karten Beschreibung
                                    </label>
                                    <textarea
                                      rows={2}
                                      value={
                                        sec.appCardSubtitle !== undefined
                                          ? sec.appCardSubtitle
                                          : 'Mit der CVB App hast Du Deinen Caravan-Vermieter-Bund direkt in der Hand...'
                                      }
                                      onChange={(e) =>
                                        setSections((prev) =>
                                          prev.map((s, i) =>
                                            i === idx ? { ...s, appCardSubtitle: e.target.value } : s
                                          )
                                        )
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-xs text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                    />
                                  </div>
                                  <div>
                                    <label className="block font-spartan font-bold text-[11px] uppercase tracking-wider text-[#384808] mb-1">
                                      QR / Download URL
                                    </label>
                                    <input
                                      type="url"
                                      value={
                                        sec.appDownloadUrl !== undefined
                                          ? sec.appDownloadUrl
                                          : 'https://qrco.de/CVB-Vermieter-APP'
                                      }
                                      onChange={(e) =>
                                        setSections((prev) =>
                                          prev.map((s, i) =>
                                            i === idx ? { ...s, appDownloadUrl: e.target.value } : s
                                          )
                                        )
                                      }
                                      className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-xs font-mono text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                    />
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                      <label className="block font-spartan font-bold text-[11px] uppercase tracking-wider text-[#384808] mb-1">
                                        App Store URL
                                      </label>
                                      <input
                                        type="url"
                                        value={
                                          sec.appStoreUrl !== undefined
                                            ? sec.appStoreUrl
                                            : 'https://apps.apple.com/de/app/cvb-vermieter-app/id6745691091'
                                        }
                                        onChange={(e) =>
                                          setSections((prev) =>
                                            prev.map((s, i) =>
                                              i === idx ? { ...s, appStoreUrl: e.target.value } : s
                                            )
                                          )
                                        }
                                        className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-xs font-mono text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                      />
                                    </div>
                                    <div>
                                      <label className="block font-spartan font-bold text-[11px] uppercase tracking-wider text-[#384808] mb-1">
                                        Google Play URL
                                      </label>
                                      <input
                                        type="url"
                                        value={
                                          sec.googlePlayUrl !== undefined
                                            ? sec.googlePlayUrl
                                            : 'https://play.google.com/store/apps/details?id=de.einfach.cvbvermieterapp.production'
                                        }
                                        onChange={(e) =>
                                          setSections((prev) =>
                                            prev.map((s, i) =>
                                              i === idx ? { ...s, googlePlayUrl: e.target.value } : s
                                            )
                                          )
                                        }
                                        className="w-full px-3 py-2 rounded-xl border border-[#A09048]/35 text-xs font-mono text-[#242E05] bg-white focus:outline-none focus:border-[#384808]"
                                      />
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Trust Items */}
                            {fields.items && Array.isArray(sec.items) && sec.items.length > 0 && (
                              <div className="p-5 bg-white rounded-2xl border border-[#A09048]/30 space-y-3">
                                <span className="block font-spartan font-bold text-xs uppercase tracking-wider text-[#242E05]">
                                  Vorteils-Kacheln ({sec.items.length})
                                </span>
                                {sec.items.map((item, itemIdx) => (
                                  <div
                                    key={itemIdx}
                                    className="rounded-xl border border-[#A09048]/25 bg-[#F9F8F3] p-3 space-y-2"
                                  >
                                    <input
                                      type="text"
                                      value={item.title}
                                      onChange={(e) =>
                                        setSections((prev) =>
                                          prev.map((s, i) =>
                                            i === idx
                                              ? {
                                                  ...s,
                                                  items: s.items.map((it, j) =>
                                                    j === itemIdx
                                                      ? { ...it, title: e.target.value }
                                                      : it
                                                  ),
                                                }
                                              : s
                                          )
                                        )
                                      }
                                      className="w-full rounded-lg border border-[#A09048]/30 px-2.5 py-1.5 text-xs font-bold text-[#384808] bg-white focus:outline-none focus:border-[#384808]"
                                    />
                                    <textarea
                                      rows={2}
                                      value={item.text}
                                      onChange={(e) =>
                                        setSections((prev) =>
                                          prev.map((s, i) =>
                                            i === idx
                                              ? {
                                                  ...s,
                                                  items: s.items.map((it, j) =>
                                                    j === itemIdx
                                                      ? { ...it, text: e.target.value }
                                                      : it
                                                  ),
                                                }
                                              : s
                                          )
                                        )
                                      }
                                      className="w-full rounded-lg border border-[#A09048]/30 px-2.5 py-1.5 text-xs text-[#585828] bg-white focus:outline-none focus:border-[#384808]"
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* 6. EINSTELLUNGEN */}
              {activeTab === 'settings' && settings && (
                <div className="bg-white rounded-[24px] border border-[#A09048]/30 p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-spartan text-2xl font-black text-[#384808]">
                      Allgemeine Einstellungen &amp; Passwort
                    </h2>
                    <button onClick={saveSettings} className="tech-cta-primary">
                      <Save size={16} />
                      <span>Einstellungen speichern</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <label className="space-y-1">
                      <span className="font-bold text-[#384808]">
                        Empfänger-E-Mail für Anfragen
                      </span>
                      <input
                        type="email"
                        value={settings.recipientEmail || ''}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            recipientEmail: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-[#A09048]/35 px-3 py-2.5 text-sm text-[#384808] focus:outline-none focus:border-[#384808]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[#384808]">
                        Absendername (E-Mails)
                      </span>
                      <input
                        type="text"
                        value={settings.senderName || ''}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            senderName: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-[#A09048]/35 px-3 py-2.5 text-sm text-[#384808] focus:outline-none focus:border-[#384808]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[#384808]">
                        Kontakt-E-Mail (Website)
                      </span>
                      <input
                        type="email"
                        value={settings.contactEmail || ''}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            contactEmail: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-[#A09048]/35 px-3 py-2.5 text-sm text-[#384808] focus:outline-none focus:border-[#384808]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[#384808]">
                        Kontakt-Telefon (Website)
                      </span>
                      <input
                        type="text"
                        value={settings.contactPhone || ''}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            contactPhone: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-[#A09048]/35 px-3 py-2.5 text-sm text-[#384808] focus:outline-none focus:border-[#384808]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[#384808]">
                        Unternehmensname (Footer / Kontakt)
                      </span>
                      <input
                        type="text"
                        value={settings.companyName || ''}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            companyName: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-[#A09048]/35 px-3 py-2.5 text-sm text-[#384808] focus:outline-none focus:border-[#384808]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[#384808]">
                        Adresse (Footer / Kontakt)
                      </span>
                      <input
                        type="text"
                        value={settings.companyAddress || ''}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            companyAddress: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-[#A09048]/35 px-3 py-2.5 text-sm text-[#384808] focus:outline-none focus:border-[#384808]"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1 text-xs">
                    <span className="font-bold text-[#384808]">
                      CVB-Website (Link „Mehr erfahren" & Footer)
                    </span>
                    <input
                      type="url"
                      value={settings.cvbWebsiteUrl || ''}
                      placeholder="https://caravan-vermieter-bund.de"
                      onChange={(e) =>
                        setSettings({ ...settings, cvbWebsiteUrl: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#A09048]/35 px-3 py-2.5 text-sm text-[#384808] focus:outline-none focus:border-[#384808]"
                    />
                  </label>

                  <div className="pt-4 border-t border-[#A09048]/25 space-y-3">
                    <h3 className="font-spartan font-black text-base text-[#384808]">
                      SEO-Metadaten (Startseite)
                    </h3>
                    <div className="space-y-3 text-xs">
                      <label className="block space-y-1">
                        <span className="font-bold text-[#384808]">
                          Seitentitel (Title-Tag)
                        </span>
                        <input
                          type="text"
                          value={settings.pageTitle || ''}
                          onChange={(e) =>
                            setSettings({ ...settings, pageTitle: e.target.value })
                          }
                          className="w-full rounded-xl border border-[#A09048]/35 px-3 py-2.5 text-sm text-[#384808] focus:outline-none focus:border-[#384808]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-bold text-[#384808]">
                          Meta-Beschreibung
                        </span>
                        <textarea
                          rows={2}
                          value={settings.pageDescription || ''}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              pageDescription: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-[#A09048]/35 px-3 py-2.5 text-sm text-[#384808] focus:outline-none focus:border-[#384808]"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#A09048]/25 space-y-3">
                    <h3 className="font-spartan font-black text-base text-[#384808]">
                      Admin-Passwort ändern (optional)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          Aktuelles Passwort
                        </span>
                        <input
                          type="password"
                          value={currentPw}
                          onChange={(e) => setCurrentPw(e.target.value)}
                          className="w-full rounded-xl border border-[#A09048]/35 px-3 py-2.5 text-sm text-[#384808] focus:outline-none focus:border-[#384808]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-[#384808]">
                          Neues Passwort (mind. 8 Zeichen)
                        </span>
                        <input
                          type="password"
                          value={newPw}
                          onChange={(e) => setNewPw(e.target.value)}
                          className="w-full rounded-xl border border-[#A09048]/35 px-3 py-2.5 text-sm text-[#384808] focus:outline-none focus:border-[#384808]"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};

