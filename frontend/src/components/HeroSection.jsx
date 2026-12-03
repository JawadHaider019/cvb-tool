'use client';

import React from 'react';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { scrollToAnchor } from '@/lib/scroll.js';

const DEFAULT_TITLE = 'Wohnmobil und Wohnwagen vermieten';
const DEFAULT_ACCENT = 'und versichern';
const DEFAULT_LEAD =
  'Versicherungslösungen und Services für Vermieter und die, die es werden wollen.';
const DEFAULT_BODY = [
  'Beim Caravan-Vermieter-Bund handelt es sich um ein B2B Netzwerk für ambitionierte Wohnmobilvermieter.',
  'Wir bieten professionelle Lösungen bereits ab dem 1. Wohnmobil oder Wohnwagen.',
  'Für Vermieter ab 10 Fahrzeugen haben wir eine Flottenlösung, die besonders attraktiv ist.',
];

export const HeroSection = ({ section, cvbWebsiteUrl }) => {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springConfig = { damping: 28, stiffness: 130, mass: 0.55 };
  const smoothX = useSpring(mouseX, springConfig);
  const smoothY = useSpring(mouseY, springConfig);

  const bgX = useTransform(smoothX, [-0.5, 0.5], [16, -16]);
  const bgY = useTransform(smoothY, [-0.5, 0.5], [10, -10]);
  const contentX = useTransform(smoothX, [-0.5, 0.5], [-6, 6]);
  const contentY = useTransform(smoothY, [-0.5, 0.5], [-4, 4]);

  const handleMouseMove = (e) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: coarse)').matches
    ) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(x);
    mouseY.set(y);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  // Hero copy is editable in the admin panel; the constants above are only
  // used while a field is still empty.
  const title = section?.title?.trim() || DEFAULT_TITLE;
  const accentWord =
    section?.accentWord?.trim() || (section?.title?.trim() ? '' : DEFAULT_ACCENT);
  const lead = section?.subtitle?.trim() || DEFAULT_LEAD;
  const bodyParagraphs = section?.body?.trim()
    ? section.body
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    : DEFAULT_BODY;

  const scrollTo = (id) => scrollToAnchor(id);

  return (
    <section
      id="top"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative min-h-[92vh] lg:min-h-screen flex flex-col justify-between overflow-hidden bg-[#172002] text-white select-none border-b border-[#A09048]/30"
      style={{ perspective: '1200px' }}
    >
      {/* Ambient Glow */}
      <div className="absolute top-1/4 -left-20 w-[550px] h-[550px] rounded-full bg-[#A09048]/15 blur-[130px] pointer-events-none z-0" />

      {/* Full-bleed Parallax Hero Background Photo showing behind Navbar & Hero */}
      <motion.div
        style={{ x: bgX, y: bgY, scale: 1.05 }}
        className="absolute inset-0 w-full h-full pointer-events-none will-change-transform z-0 overflow-hidden"
      >
        <Image
          src={section?.image || '/images/luxury_camper_hero.jpg'}
          alt={section?.imageAlt || 'Modernes Wohnmobil für die Selbstfahrervermietung'}
          fill
          priority
          sizes="100vw"
          className="object-cover object-[22%_center] md:object-[28%_center] lg:object-center"
        />
        {/* Dark Olive Lighter Overlay - lets the scenic background shine through vividly */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#172002]/75 via-[#242E05]/50 via-55% to-[#172002]/15 md:to-transparent pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#172002]/45 via-transparent to-[#172002]/65 pointer-events-none" />
      </motion.div>

      {/* Hero Editorial Content (the navbar is rendered at page level).
          The header is fixed and transparent over this section, so the top
          padding has to clear it: page.jsx uses pt-[84px] as the spacer when
          the hero does not lead the page. py-12 (48px) was less than that, so
          on phones, where the copy is tall enough to fill the section and stop
          justify-center from pushing it down, the headline ran under the logo. */}
      <div className="relative z-10 max-w-[1400px] w-full mx-auto px-4 sm:px-8 lg:px-12 flex-1 flex flex-col justify-center pt-24 pb-12 sm:pt-28 sm:pb-20 lg:py-24">
        <motion.div
          style={{ x: contentX, y: contentY }}
          className="max-w-3xl xl:max-w-4xl will-change-transform"
        >

          {/* Spartan Black Headline with Hand-Drawn Gold Swoosh Accent */}
          <motion.h1
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.8,
              delay: 0.15,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="font-spartan font-black uppercase text-[34px] min-[400px]:text-[38px] sm:text-5xl lg:text-6xl xl:text-[72px] leading-[0.98] sm:leading-[0.96] tracking-[-0.025em] mb-6 text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)] break-words"
          >
            <span className="block text-white">{title}</span>
            {accentWord && (
            <span className="block text-[27px] min-[400px]:text-[30px] sm:text-4xl lg:text-5xl xl:text-6xl font-black mt-2 text-white leading-[1.05] break-words">
              <span className="relative inline-block text-[#A09048]">
                {accentWord}
                <svg
                  className="absolute left-0 -bottom-2 sm:-bottom-3 w-full h-2.5 sm:h-3.5 overflow-visible pointer-events-none"
                  viewBox="0 0 400 24"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M6 17C90 5 250 3 394 12"
                    fill="none"
                    stroke="#A09048"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="text-[#889028]">.</span>
              </span>
            </span>
            )}
          </motion.h1>

          {/* Editorial content — all lines come from the admin panel */}
          <div className="space-y-3 max-w-2xl sm:max-w-3xl mb-8">
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.25 }}
              className="text-base sm:text-lg text-[#F4F2E6]/90 font-normal leading-relaxed"
            >
              {lead}
            </motion.p>
            {bodyParagraphs.map((paragraph, idx) => (
              <motion.p
                key={idx}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.28 + idx * 0.035 }}
                className={
                  idx === 0
                    ? 'text-base sm:text-lg text-[#F4F2E6]/90 font-normal leading-relaxed'
                    : 'text-sm sm:text-base text-white font-semibold leading-relaxed'
                }
              >
                {paragraph}
              </motion.p>
            ))}
          </div>

          {/* Action CTAs - 100% exact links */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="flex flex-row flex-wrap items-center gap-3 sm:gap-4 w-full sm:w-auto"
          >
            {/* Primary CTA: scrolls to the live price calculator (Project Brief, Phase 1) */}
            <button
              type="button"
              onClick={() => scrollToAnchor('rechner', 'versicherungen')}
              className="tech-cta-primary group animate-cta-pulse cursor-pointer shadow-xl hover:shadow-2xl basis-full sm:basis-auto justify-between whitespace-nowrap"
            >
              <span>{section?.ctaText || 'Tarif jetzt berechnen'}</span>
              <span className="tech-ci">
                <ArrowRight size={17} />
              </span>
            </button>

            <a
              href={cvbWebsiteUrl || 'https://caravan-vermieter-bund.de'}
              target="_blank"
              rel="noopener noreferrer"
              className="tech-cta-ghost flex-1 sm:flex-none justify-center whitespace-nowrap cursor-pointer bg-white/10 hover:bg-white/20 text-white border border-[#A09048]/40 shadow-xs"
            >
              <span>{section?.secondaryCtaText || 'Mehr erfahren'}</span>
            </a>

            <button
              onClick={() => scrollTo('faq')}
              className="tech-cta-ghost shrink-0 whitespace-nowrap cursor-pointer bg-white/10 hover:bg-white/20 text-white border border-[#A09048]/40 shadow-xs"
            >
              <span>Fragen?</span>
            </button>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
};
