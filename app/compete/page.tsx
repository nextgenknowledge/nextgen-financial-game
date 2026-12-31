import type { Metadata } from 'next';
import { CompeteApp } from '@/compete/CompeteApp';

const TITLE = 'Trading Competition | Fin City';
const DESCRIPTION = 'A free trading contest in Fin City. Start with $10,000 of pretend money, trade ten stocks and three crypto coins for 100 market days, and win a share of $300.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/compete/' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: 'https://fincity.dev/compete/', siteName: 'Fin City', type: 'website', images: ['/share.jpg'] },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: ['/share.jpg'] },
};

/** The contest page: no 3D world, so it loads fast on phones and school laptops. */
export default function CompetePage() {
  return <CompeteApp />;
}
