import type { Metadata, Viewport } from 'next';
import { Manager } from '@/compete/manager/Manager';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

export const metadata: Metadata = {
  title: 'Fin City Competition Manager',
  description: 'The Fin City team page for running the trading competition.',
  robots: { index: false, follow: false },
  manifest: `${BASE}/compete/manager.webmanifest`,
  applicationName: 'Fin City Competition Manager',
  appleWebApp: { capable: true, title: 'FC Manager', statusBarStyle: 'default' },
};

export const viewport: Viewport = { themeColor: '#0f1a3d' };

/** The team's private page (behind Cloudflare Access): see docs/COMPETE.md. */
export default function ManagerPage() {
  return <Manager />;
}
