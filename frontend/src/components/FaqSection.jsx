'use client';

import React, { useState, useMemo } from 'react';
import {
  LayoutGrid,
  ArrowRight,
  Plus,
  Caravan,
  ShieldCheck,
  Repeat,
  HelpCircle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ScrollReveal } from './ScrollReveal.jsx';
import { scrollToAnchor, CONTACT_ANCHORS } from '@/lib/scroll.js';

export const FaqSection = ({
  section,
  faqs,
  contactEmail,
}) => {
  const visibleFaqs = useMemo(
    () =>
      [...faqs]
        .filter((f) => f.visible)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [faqs]
  );

  const categories = useMemo(
    () => [
      { id: 'all', name: 'Alle Fragen', icon: LayoutGrid },
      { id: 'wechsel', name: 'Wechsel & Zulassung', icon: Repeat },
      { id: 'fahrzeuge', name: 'Wohnwagen & Flotte', icon: Caravan },
      { id: 'tarife', name: 'Tarife & Schutz', icon: ShieldCheck },
    ],
    []
  );

  const [activeCategory, setActiveCategory] = useState('all');
  const [openIds, setOpenIds] = useState(() => {
    const first = visibleFaqs[0]?.id;
    return first ? { [first]: true } : {};
  });

  const toggle = (id) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const categorizedFaqs = useMemo(() => {
    return visibleFaqs.map((faq) => {
      const q = faq.question.toLowerCase();
      let categoryId = 'tarife';

      if (q.includes('wechsel') || q.includes('angemeldet') || q.includes('privat') || q.includes('renta')) {
        categoryId = 'wechsel';
      } else if (q.includes('wohnwagen') || q.includes('flotte') || q.includes('10 fahrzeuge')) {
        categoryId = 'fahrzeuge';
      } else {
        categoryId = 'tarife';
      }

      return { ...faq, categoryId };
    });
  }, [visibleFaqs]);

  const displayCategories = useMemo(() => {
    const mainCategories = categories.filter((c) => c.id !== 'all');
    if (activeCategory === 'all') {
      return mainCategories;
    }
    return mainCategories.filter((c) => c.id === activeCategory);
  }, [activeCategory, categories]);

  const categoryCounts = useMemo(() => {
    const counts = {
      all: categorizedFaqs.length,
      wechsel: 0,
      fahrzeuge: 0,
      tarife: 0,
    };
    categorizedFaqs.forEach((f) => {
      if (counts[f.categoryId] !== undefined) {
        counts[f.categoryId] += 1;
      }
    });
    return counts;
  }, [categorizedFaqs]);

  const scrollToContact = () => scrollToAnchor(...CONTACT_ANCHORS);

  if (visibleFaqs.length === 0) return null;

  return (
    <section
      id="faq"
      className="relative py-14 sm:py-16 lg:py-20 bg-[#fff] text-[#384808] border-b border-[#A09048]/25 overflow-hidden"
    >
      {/* Background glow */}
      <div className="absolute top-1/2 right-1/4 w-[600px] h-[600px] bg-[#A09048]/10 rounded-full blur-[150px] pointer-events-none" />

      <div className="relative max-w-[1400px] mx-auto px-4 sm:px-10 lg:px-14">
        {/* Split Header matching cvb-office */}
        <ScrollReveal>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-end mb-10 sm:mb-16 pb-6 sm:pb-8 border-b border-[#A09048]/20">
            <div className="lg:col-span-7 xl:col-span-8">
              <div className="tech-tag mb-4">
                <HelpCircle size={13} className="text-[#889028] shrink-0" strokeWidth={2.4} />
                <span className="font-spartan font-bold text-xs uppercase tracking-wider text-[#384808]">
                  {section?.badge || 'HÄUFIG GESTELLTE FRAGEN'}
                </span>
              </div>

              <h2 className="font-spartan text-[28px] sm:text-5xl lg:text-6xl font-black uppercase text-[#384808] leading-[1.05] sm:leading-[1.02] tracking-tight">
                {section?.title ? (
                  section.title
                ) : (
                  <>
                    FAQ · HÄUFIGE{' '}
                    <span className="text-[#889028]">
                      FRAGEN<span className="text-[#A09048]">.</span>
                    </span>
                  </>
                )}
              </h2>
            </div>

            <div className="lg:col-span-5 xl:col-span-4 flex flex-col justify-end">
              <p className="text-sm sm:text-base text-[#585828] font-normal leading-relaxed">
                {section?.subtitle ||
                  'Antworten auf die wichtigsten Fragen rund um Wechsel, Zulassung, Wohnwagen und Flottenlösungen beim CVB.'}
              </p>
            </div>
          </div>
        </ScrollReveal>

        {/* 2-Column Master Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start">
          {/* LEFT SIDEBAR: Category Pills + Dark Bento Card */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-4 space-y-5 lg:sticky lg:top-28"
          >
            <div className="bg-white/80 backdrop-blur-md p-1.5 sm:p-2 rounded-2xl lg:rounded-[28px] border border-[#A09048]/25 shadow-xs flex lg:flex-col overflow-x-auto lg:overflow-visible gap-1.5 lg:gap-0 lg:space-y-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {categories.map((cat) => {
                const Icon = cat.icon;
                const isActive = activeCategory === cat.id;
                const count = categoryCounts[cat.id] || 0;

                return (
                  <button
                    key={cat.id}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`shrink-0 lg:shrink lg:w-full flex items-center justify-between gap-2.5 lg:gap-0 px-3.5 py-2.5 lg:px-4 lg:py-3.5 rounded-xl lg:rounded-2xl text-left transition-all cursor-pointer group ${
                      isActive
                        ? 'bg-[#384808] text-white shadow-md'
                        : 'text-[#384808] hover:bg-[#F4F2E6] hover:text-[#2D3A06]'
                    }`}
                  >
                    <div className="flex items-center gap-2 lg:gap-3">
                      <div
                        className={`w-7 h-7 lg:w-8 lg:h-8 rounded-lg lg:rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                          isActive
                            ? 'bg-[#A09048] text-white'
                            : 'bg-[#F4F2E6] text-[#889028] group-hover:bg-white'
                        }`}
                      >
                        <Icon size={15} className="lg:w-4 lg:h-4" />
                      </div>
                      <span className="font-spartan font-bold text-xs lg:text-sm tracking-tight whitespace-nowrap lg:whitespace-normal">
                        {cat.name}
                      </span>
                    </div>

                    <span
                      className={`text-[11px] lg:text-xs font-mono font-bold px-2 py-0.5 rounded-full transition-colors shrink-0 ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-stone-100 text-[#585828] group-hover:bg-white'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Desktop Dark Bento Card */}
            <div className="hidden lg:block relative rounded-[28px] p-7 bg-[#242E05] text-white border border-[#A09048]/35 shadow-xl overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-[#A09048]/20 rounded-full blur-2xl pointer-events-none" />
              <div className="relative z-10">
                <h3 className="font-spartan font-black text-xl text-white uppercase tracking-tight mb-2">
                  Noch Fragen offen?
                </h3>
                <p className="text-xs text-[#F4F2E6]/85 leading-relaxed mb-5">
                  Unser Team hilft Ihnen gerne bei Fragen zu Tarifen,
                  Versicherungswechsel oder Flottenlösungen weiter.
                </p>

                <div className="text-xs font-mono text-[#F4F2E6] font-bold mb-6 break-all">
                  {contactEmail}
                </div>

                <button
                  onClick={scrollToContact}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-white text-[#384808] hover:bg-[#F4F2E6] font-spartan font-bold text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md group"
                >
                  <span>Team kontaktieren</span>
                  <ArrowRight
                    size={14}
                    className="group-hover:translate-x-1 transition-transform text-[#889028]"
                  />
                </button>
              </div>
            </div>
          </motion.div>

          {/* RIGHT COLUMN: Accordion Grouped by Category */}
          <div className="lg:col-span-8 space-y-8 sm:space-y-10">
            {displayCategories.map((cat, catIdx) => {
              const catFaqs = categorizedFaqs.filter(
                (f) => f.categoryId === cat.id
              );
              if (catFaqs.length === 0) return null;

              const CategoryIcon = cat.icon;

              return (
                <motion.div
                  key={cat.id}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.45, delay: catIdx * 0.05 }}
                  className="space-y-3.5 sm:space-y-4"
                >
                  <div className="flex items-center gap-3 pt-1 sm:pt-2 pb-1">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#A09048] text-white flex items-center justify-center shadow-sm shrink-0">
                      <CategoryIcon size={17} className="sm:w-[18px] sm:h-[18px]" />
                    </div>
                    <h3 className="font-spartan font-black text-lg sm:text-2xl text-[#384808] uppercase tracking-tight">
                      {cat.name}
                    </h3>
                  </div>

                  <div className="space-y-3">
                    {catFaqs.map((faq) => {
                      const isOpen = !!openIds[faq.id];

                      return (
                        <motion.div
                          key={faq.id}
                          whileHover={{ y: -2 }}
                          transition={{ duration: 0.18 }}
                          className={`bg-white rounded-2xl sm:rounded-3xl border transition-colors duration-300 overflow-hidden ${
                            isOpen
                              ? 'border-[#384808] shadow-[0_8px_25px_rgba(56,72,8,0.08)]'
                              : 'border-[#A09048]/25 hover:border-[#889028] shadow-xs'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggle(faq.id)}
                            aria-expanded={isOpen}
                            className="w-full px-4 sm:px-8 py-4 sm:py-5 text-left flex items-center justify-between gap-3 sm:gap-4 cursor-pointer focus:outline-none group select-none"
                          >
                            <span className="font-spartan text-sm sm:text-lg font-bold text-[#384808] group-hover:text-[#889028] transition-colors leading-snug">
                              {faq.question}
                            </span>

                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform duration-300 ${
                                isOpen
                                  ? 'bg-[#384808] text-white rotate-45 shadow-sm'
                                  : 'bg-[#F4F2E6] text-[#889028] group-hover:bg-[#A09048] group-hover:text-white'
                              }`}
                            >
                              <Plus size={16} strokeWidth={2.5} />
                            </div>
                          </button>

                          <AnimatePresence initial={false}>
                            {isOpen && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{
                                  duration: 0.25,
                                  ease: [0.16, 1, 0.3, 1],
                                }}
                                className="overflow-hidden"
                              >
                                <div className="px-4 sm:px-8 pb-5 sm:pb-6 pt-2 text-xs sm:text-sm text-[#585828] leading-relaxed border-t border-[#A09048]/15">
                                  <p className="whitespace-pre-line">{faq.answer}</p>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      );
                    })}
                  </div>
                </motion.div>
              );
            })}

            {/* Mobile Dark Bento Card */}
            <div className="lg:hidden relative rounded-[24px] p-6 bg-[#242E05] text-white border border-[#A09048]/35 shadow-xl overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-[#A09048]/20 rounded-full blur-2xl pointer-events-none" />
              <div className="relative z-10">
                <h3 className="font-spartan font-black text-lg text-white uppercase tracking-tight mb-2">
                  Noch Fragen offen?
                </h3>
                <p className="text-xs text-[#F4F2E6]/85 leading-relaxed mb-4">
                  Unser Team hilft Ihnen gerne bei Fragen zu Tarifen,
                  Versicherungswechsel oder Flottenlösungen weiter.
                </p>
                <div className="text-xs font-mono text-[#F4F2E6] font-bold mb-5 break-all">
                  {contactEmail}
                </div>
                <button
                  onClick={scrollToContact}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-white text-[#384808] hover:bg-[#F4F2E6] font-spartan font-bold text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md group"
                >
                  <span>Team kontaktieren</span>
                  <ArrowRight
                    size={14}
                    className="group-hover:translate-x-1 transition-transform text-[#889028]"
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

