'use client';
/**
 * Bank: everything about your money in one app. The front page is your balances and a short list of
 * pages; each opens on its own (`open({ type: 'phone', app: 'bank', arg: 'goals' })`).
 */
import { useGame } from '@/store/game';
import { useUI } from '@/store/ui';
import { playSfx } from '@/engine/audio';
import { Section } from '../../kit';
import { money, pct, shortMoney } from '../../format';
import { TransferForm, CDsPanel, LoansPanel, CardPanel, LedgerList, MonthHistory } from '../../services/bankParts';
import { savingsApy, savingsMonthlyRate } from '@/game/finance/accounts';
import { netWorth } from '@/game/finance/netWorth';
import { totalMonthlyBills } from '@/game/sim/catalog';
import type { WorldState } from '@/game/types';
import { appShown } from '../reveal';
import { GoalsApp } from './GoalsApp';
import { BillsApp } from './BillsApp';
import { NetWorthApp } from './NetWorthApp';
import { CreditReport } from './CreditApp';
import { TaxesApp } from './TaxesApp';

interface BankPage {
  id: string;
  name: string;
  icon: string;
  /** One line on what the page is for. */
  about: string;
  /** The number worth seeing before opening it. */
  now?: (w: WorldState) => string;
  shown?: (w: WorldState) => boolean;
}
const hasAccount = (w: WorldState) => w.finance.hasChecking || w.finance.hasSavings;
const owed = (w: WorldState) => {
  const n = netWorth(w);
  return n.loans + n.mortgage + n.card;
};

export const BANK_PAGES: BankPage[] = [
  { id: 'move', name: 'Move money', icon: '↔️', about: 'Between checking, savings and CDs', shown: hasAccount },
  { id: 'goals', name: 'Goals', icon: '🎯', about: 'Save up for something', now: (w) => (w.finance.goals.length ? String(w.finance.goals.length) : ''), shown: (w) => appShown(w, 'goals') },
  { id: 'bills', name: 'Bills', icon: '🧾', about: 'What you pay every month', now: (w) => `${shortMoney(totalMonthlyBills(w))}/mo`, shown: (w) => appShown(w, 'bills') },
  { id: 'loans', name: 'Loans and credit', icon: '💳', about: 'Loans, your card and your credit', now: (w) => (owed(w) > 0 ? `Owe ${shortMoney(owed(w))}` : ''), shown: hasAccount },
  { id: 'networth', name: 'Net worth', icon: '📈', about: 'What you own minus what you owe', now: (w) => shortMoney(netWorth(w).total) },
  { id: 'taxes', name: 'Taxes', icon: '🏛️', about: 'What you owe and how it is worked out', shown: (w) => w.difficulty === 'advanced' && appShown(w, 'taxes') },
  { id: 'history', name: 'History', icon: '📜', about: 'Monthly reports and every payment', shown: hasAccount },
];

/** Where your money is, in one glance (the teller's screen has the longer version). */
function Balances() {
  const w = useGame((s) => s.world!);
  const f = w.finance;
  const cds = f.cds.reduce((s, c) => s + c.value, 0);
  const rows = [
    { name: 'In your pocket', value: money(f.cash), note: 'Easy to spend' },
    { name: 'Checking', value: f.hasChecking ? money(f.checking) : 'Not open', note: 'Everyday money' },
    { name: 'Savings', value: f.hasSavings ? money(f.savings) : 'Not open', note: w.difficulty === 'entry' ? `Earns ${(savingsMonthlyRate(w) * 100).toFixed(1)}% a month` : `${pct(savingsApy(w), 2)} APY` },
    ...(cds > 0 ? [{ name: 'CDs', value: money(cds), note: `${f.cds.length} locked` }] : []),
  ];
  return (
    <dl className="bank-bal">
      {rows.map((r) => (
        <div key={r.name}>
          <dt>{r.name}</dt>
          <dd>{r.value}</dd>
          <small>{r.note}</small>
        </div>
      ))}
    </dl>
  );
}

export function BankApp({ page }: { page?: string }) {
  const w = useGame((s) => s.world!);
  const open = useUI((s) => s.open);
  if (page === 'goals') return <GoalsApp />;
  if (page === 'bills') return <BillsApp />;
  if (page === 'networth') return <NetWorthApp />;
  if (page === 'taxes') return <TaxesApp />;
  if (page === 'move')
    return (
      <>
        <Balances />
        <TransferForm allowCash={false} />
        <p className="tiny muted">This moves money between accounts. To deposit or withdraw cash, use an ATM or the bank teller.</p>
        <CDsPanel />
      </>
    );
  if (page === 'loans')
    return (
      <>
        <CardPanel />
        <LoansPanel />
        {w.difficulty === 'advanced' && <CreditReport />}
      </>
    );
  if (page === 'history')
    return (
      <>
        <Section title="Monthly reports">
          <MonthHistory />
        </Section>
        <Section title="Recent transactions">
          <LedgerList />
        </Section>
      </>
    );
  return (
    <div>
      <Balances />
      {!hasAccount(w) && (
        <p className="card tint-gold" style={{ marginTop: 12 }}>
          You don&apos;t have a bank account yet. Visit the <b>Fin City Bank</b> teller in the park to open one.
        </p>
      )}
      <div className="bank-pages">
        {BANK_PAGES.filter((p) => !p.shown || p.shown(w)).map((p) => (
          <button key={p.id} type="button" data-app={p.id} onClick={() => (playSfx('pop'), open({ type: 'phone', app: 'bank', arg: p.id }))}>
            <span aria-hidden="true">{p.icon}</span>
            <span>
              <b>{p.name}</b>
              <small>{p.about}</small>
            </span>
            {p.now && <em>{p.now(w)}</em>}
            <i aria-hidden="true">▶</i>
          </button>
        ))}
      </div>
    </div>
  );
}
