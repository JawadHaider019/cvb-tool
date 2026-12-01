import React from 'react';
import { headers } from 'next/headers';
import { fetchAdminSession } from '@/lib/api.js';
import { AdminPanel } from '@/components/AdminPanel.jsx';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Admin-Bereich | SelbstfahrerVermietversicherung.online',
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const hdrs = await headers();
  const cookieHeader = hdrs.get('cookie') || '';
  const authenticated = await fetchAdminSession(cookieHeader);
  return <AdminPanel initialAuthenticated={authenticated} />;
}
