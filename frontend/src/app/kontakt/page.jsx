import React from 'react';
import { fetchPublicContent } from '@/lib/api.js';
import { KontaktContent } from '@/components/KontaktContent.jsx';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Kontakt | SelbstfahrerVermietversicherung.online',
  description:
    'Kontakt zum Caravan-Vermieter-Bund (CVB): persönliche Beratung zur Selbstfahrervermietversicherung für Wohnmobile und Wohnwagen.',
};

export default async function KontaktPage() {
  const content = await fetchPublicContent();
  return <KontaktContent settings={content.generalSettings || {}} />;
}
