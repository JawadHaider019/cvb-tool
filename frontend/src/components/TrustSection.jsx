'use client';

import React from 'react';
import Image from 'next/image';
import { ShieldCheck, Check, ArrowRight } from 'lucide-react';
import { ScrollReveal } from './ScrollReveal.jsx';
import { SectionHeader } from './SectionHeader.jsx';
import { TiltCard3D } from './TiltCard3D.jsx';
import { scrollToAnchor, CONTACT_ANCHORS } from '@/lib/scroll.js';

const DEFAULT_ITEMS = [
  {
    title: 'Speziell für Selbstfahrervermietfahrzeuge',
    text: 'Keine Grauzonen wie bei privaten Kfz-Policen — alle Tarife sind ausdrücklich für die gewerbliche und private Vermietung an Selbstfahrer konzipiert.',
  },
  {
    title: 'Persönliche Beratung & ein Ansprechpartner',
    text: 'Von der Fahrzeugzulassung über die eVB-Nummer bis zum Schadenfall steht Ihnen ein spezialisiertes Team direkt zur Seite.',
  },
  {
    title: 'Ab dem 1. Fahrzeug bis zur Flotte',
    text: 'Einstieg bereits mit einem einzelnen Wohnmobil oder Wohnwagen möglich — mit klaren Jahresbeiträgen ohne versteckte Überraschungen.',
  },
  {
    title: 'Unterschlagung & Zubehör abgesichert',
    text: 'Je nach Tarif ist das Veruntreuungsrisiko bei ordnungsgemäßer Übergabe sowie typisches Campingzubehör bereits mitversichert.',
  },
];

/**
 * "Warum über den CVB versichern?" — the trust/benefits section from the
 * project brief. Title, subtitle, badge, the benefit items and the image are
 * all editable in the admin panel.
 */
export const TrustSection = ({ section }) => {
  const items =
    Array.isArray(section?.items) && section.items.length > 0
      ? section.items
      : DEFAULT_ITEMS;

  const scrollToCalculator = () => scrollToAnchor('rechner', ...CONTACT_ANCHORS);

  return (
    <section
      id="vorteile"
      className="py-16 sm:py-22 bg-[#FBFBFA] border-b border-[#A09048]/20"
    >
      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-12 space-y-10 sm:space-y-12">
        <SectionHeader
          badge={section?.badge || 'WARUM ÜBER DEN CVB VERSICHERN?'}
          icon={ShieldCheck}
          title={section?.title || 'Ein Ansprechpartner, klare Regeln'}
          accentWord={section?.accentWord || (section?.title ? undefined : 'speziell für Vermieter')}
          subtitle={
            section?.subtitle ||
            'Als B2B-Netzwerk für professionelle Wohnmobil- und Caravan-Vermieter kennen wir die Praxis der Fahrzeugvermietung bis ins Detail.'
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Benefit cards */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6">
            {items.map((item, idx) => (
              <ScrollReveal key={item.title || idx} delay={idx * 0.08}>
                <TiltCard3D className="h-full rounded-[24px]">
                  <div className="h-full bg-white rounded-[24px] border border-[#A09048]/30 shadow-[0_12px_40px_-18px_rgba(56,72,8,0.12)] p-5 sm:p-7 space-y-3">
                    <div className="w-10 h-10 rounded-xl bg-[#384808] text-[#A09048] flex items-center justify-center shrink-0">
                      <Check size={18} strokeWidth={3} />
                    </div>
                    <h3 className="font-spartan font-black text-lg sm:text-xl text-[#384808] leading-tight">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#585828] leading-relaxed">{item.text}</p>
                  </div>
                </TiltCard3D>
              </ScrollReveal>
            ))}
          </div>

          {/* Section image + CTA */}
          <ScrollReveal delay={0.1} className="lg:col-span-5 h-full">
            <div className="h-full flex flex-col gap-5">
              {section?.image && (
                <div className="relative overflow-hidden rounded-[24px] border border-[#A09048]/30 shadow-md flex-1 min-h-[220px]">
                  <Image
                    src={section.image}
                    alt={section.imageAlt || 'Wohnmobil des Caravan-Vermieter-Bund'}
                    fill
                    sizes="(max-width: 1024px) 100vw, 40vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#172002]/55 to-transparent pointer-events-none" />
                </div>
              )}

              <div className="rounded-[24px] bg-[#384808] text-white p-6 sm:p-7 space-y-3">
                <h3 className="font-spartan font-black text-xl uppercase tracking-tight">
                  Ihren Tarif direkt berechnen
                </h3>
                <p className="text-sm text-[#F4F2E6]/85 leading-relaxed">
                  Fahrzeugart, Kaufpreis und Baujahr eingeben — Sie sehen sofort alle
                  verfügbaren CVB-Tarife im Vergleich.
                </p>
                <button
                  type="button"
                  onClick={scrollToCalculator}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#A09048] hover:bg-[#889028] text-[#172002] hover:text-white text-xs font-spartan font-bold uppercase tracking-wider transition-all cursor-pointer"
                >
                  <span>Zum Tarifrechner</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
};
