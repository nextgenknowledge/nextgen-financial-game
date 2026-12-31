import type { Metadata } from 'next';
import { RulesText, UPDATED } from '@/compete/RulesText';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const TITLE = 'Trading Competition Rules | Fin City';
const DESCRIPTION = 'The official rules for the Fin City Trading Competition: who can enter, how scores work and how winners are picked.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: '/compete/rules/' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: 'https://fincity.dev/compete/rules/', siteName: 'Fin City', type: 'website', images: ['/share.jpg'] },
};

export default function RulesPage() {
  return (
    <main className="about-page">
      <div className="about-inner">
        <h1>Fin City Trading Competition rules</h1>
        <p className="muted">Last updated {UPDATED}</p>
        <RulesText />
        <p>
          <a href={`${BASE}/compete/`}>Back to the competition</a> · <a href={`${BASE}/`}>Back to Fin City</a>
        </p>
      </div>
    </main>
  );
}
