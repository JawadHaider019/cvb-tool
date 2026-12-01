import React from 'react';
import { fetchPublicContent } from '@/lib/api.js';
import { Footer } from '@/components/Footer.jsx';
import { Header } from '@/components/Header.jsx';
import { HeroSection } from '@/components/HeroSection.jsx';
import { TrustSection } from '@/components/TrustSection.jsx';
import { BesserVermietenSection } from '@/components/BesserVermietenSection.jsx';
import { PlanOverviewSection } from '@/components/PlanOverviewSection.jsx';
import { ComparisonTableSection } from '@/components/ComparisonTableSection.jsx';
import { CalculatorSection } from '@/components/CalculatorSection.jsx';
import { AppSection } from '@/components/AppSection.jsx';
import { FaqSection } from '@/components/FaqSection.jsx';
import { ContactSection } from '@/components/ContactSection.jsx';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const content = await fetchPublicContent();
  const s = content.generalSettings || {};
  return {
    title:
      s.pageTitle ||
      'SelbstfahrerVermietversicherung.online | CVB Versicherungsrechner für Wohnmobil & Wohnwagen',
    description:
      s.pageDescription ||
      'Selbstfahrervermietversicherung für Wohnmobile und Wohnwagen vom Caravan-Vermieter-Bund (CVB). Jetzt CVB-Plus, CVB-Premium und CVB-Flex 2027 live berechnen und unverbindlich anfragen.',
  };
}

export default async function HomePage() {
  const content = await fetchPublicContent();
  const sections = content.sections || [];
  const orderedSections =
    sections.length > 0
      ? [...sections].sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
      : [
          { id: 'hero', visible: true },
          { id: 'intro', visible: true },
          { id: 'calculator', visible: true },
          { id: 'plans', visible: true },
          { id: 'comparison', visible: true },
          { id: 'trust', visible: true },
          { id: 'app', visible: true },
          { id: 'faq', visible: true },
          { id: 'contact', visible: true },
        ];

  const settings = content.generalSettings || {};
  const hasComparison = sections.some((s) => s.id === 'comparison');
  const hasApp = sections.some((s) => s.id === 'app');

  // The navbar lives at page level, so hiding or reordering any section can
  // never remove the site navigation. It only goes transparent when the dark
  // hero is the first thing on the page.
  const firstVisible = orderedSections.find((s) => s.visible !== false);
  const heroLeads = firstVisible?.id === 'hero';

  const renderSection = (sec) => {
    if (sec.visible === false) return null;
    switch (sec.id) {
      case 'hero':
        return (
          <HeroSection key={sec.id} section={sec} cvbWebsiteUrl={settings.cvbWebsiteUrl} />
        );
      case 'intro':
        return <BesserVermietenSection key={sec.id} section={sec} />;
      case 'plans':
        return (
          <React.Fragment key={sec.id}>
            <PlanOverviewSection config={content.insuranceConfig} section={sec} />
            {!hasComparison && (
              <ComparisonTableSection config={content.insuranceConfig} />
            )}
          </React.Fragment>
        );
      case 'comparison':
        return (
          <ComparisonTableSection
            key={sec.id}
            section={sec}
            config={content.insuranceConfig}
          />
        );
      case 'calculator':
        return (
          <CalculatorSection
            key={sec.id}
            section={sec}
            config={content.insuranceConfig}
          />
        );
      case 'trust':
        return (
          <React.Fragment key={sec.id}>
            <TrustSection section={sec} />
            {/* The Vermieter-App block is its own manageable section; keep it
                visible for installations whose section list predates it. */}
            {!hasApp && <AppSection />}
          </React.Fragment>
        );
      case 'app':
        return <AppSection key={sec.id} section={sec} />;
      case 'faq':
        return (
          <FaqSection
            key={sec.id}
            faqs={content.faqs || []}
            contactEmail={content.generalSettings?.contactEmail}
            section={sec}
          />
        );
      case 'contact':
        return <ContactSection key={sec.id} section={sec} settings={settings} />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header solid={!heroLeads} settings={settings} />

      <main className={`flex-1 ${heroLeads ? '' : 'pt-[84px]'}`}>
        {orderedSections.map(renderSection)}
      </main>

      <Footer settings={settings} />
    </div>
  );
}
