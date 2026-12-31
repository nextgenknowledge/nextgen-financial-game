'use client';
/**
 * Joining the leaderboard, asked once per browser. Age first, on its own with no answer filled
 * in. Under 13s keep playing for fun and nothing about them is saved. Everyone else gives a
 * nickname, their full name and one phone number or email (required), plus a parent's details
 * and OK if under 18, then reads their contact back before it's saved, since no code is sent.
 * Turnstile (Cloudflare's "I am human" check) loads only on this form.
 */
import { useEffect, useRef, useState } from 'react';
import { nicknameProblem } from '@/game/nickname';
import { ApiError, api, contactKind, type EntryForm, type Status, type Summary } from './api';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

interface Props {
  status: Status;
  onDone: (s: Summary) => void;
  onCancel: () => void;
}

declare global {
  interface Window {
    turnstile?: { render: (el: HTMLElement, opts: Record<string, unknown>) => string; reset: (id?: string) => void; remove: (id?: string) => void };
  }
}

export function EntryFlow({ status, onDone, onCancel }: Props) {
  const [step, setStep] = useState<'age' | 'young' | 'form' | 'check'>('age');
  const [age, setAge] = useState('');
  const [f, setF] = useState({ nickname: '', fullName: '', contact: '', parentName: '', parentContact: '', parentOk: false, agreeRules: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState('');
  const n = Number(age);
  const minor = n >= 13 && n < 18;
  const needsCheck = !!status.turnstileSiteKey;

  const set = (k: keyof typeof f, v: string | boolean) => setF((o) => ({ ...o, [k]: v }));

  const submitAge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isInteger(n) || n < 5 || n > 120) return setErrors({ age: 'Please enter your age in years.' });
    setErrors({});
    if (n < 13) {
      // Tell the server (so this browser stays off the board), and send nothing else
      await api.enter({ age: n }).catch(() => {});
      return setStep('young');
    }
    setStep('form');
  };

  const validate = () => {
    const e: Record<string, string> = {};
    const nick = nicknameProblem(f.nickname.trim());
    if (nick) e.nickname = nick;
    if (f.fullName.trim().length < 2) e.fullName = 'Please enter your full name.';
    if (!contactKind(f.contact)) e.contact = 'Enter a phone number or an email address.';
    if (minor) {
      if (f.parentName.trim().length < 2) e.parentName = "Please enter your parent or guardian's name.";
      if (!contactKind(f.parentContact)) e.parentContact = "Enter their phone number or email.";
      if (!f.parentOk) e.parentOk = 'Ask your parent or guardian first.';
    }
    if (!f.agreeRules) e.agreeRules = 'Please read and agree to the rules.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async () => {
    setBusy(true);
    setServerErr('');
    const form: EntryForm = { age: n, ...f, turnstile: token };
    try {
      const r = await api.enter(form);
      if (r.under13) return setStep('young');
      if (r.summary) onDone({ ...r.summary, me: r.me ?? r.summary.me });
      else onDone({ status: 'finished', run: '', test: !!status.me.admin, counts: true, entered: true, under13: false, me: r.me ?? null, results: { final: 0, ret: 0, fees: 0, trades: 0 } });
    } catch (x) {
      const err = x instanceof ApiError ? x : new ApiError('Could not save. Check your connection and try again.', 0);
      if (err.field && err.field !== 'turnstile') {
        setErrors({ [err.field]: err.message });
        setStep('form');
      } else setServerErr(err.message);
      setToken('');
    } finally {
      setBusy(false);
    }
  };

  if (step === 'young')
    return (
      <section className="ct-panel ct-entry">
        <h2 className="ct-pixel">Keep playing for fun</h2>
        <p>Prizes are for ages 13 and up, so your scores stay off the leaderboard. You can still play as much as you like.</p>
        <div className="ct-row-btns">
          <button className="ct-btn ct-btn-big" onClick={onCancel} autoFocus>
            Back to my results
          </button>
        </div>
      </section>
    );

  if (step === 'age')
    return (
      <form className="ct-panel ct-entry" onSubmit={submitAge}>
        <h2 className="ct-pixel">Join the leaderboard</h2>
        <label className="ct-field">
          <span>How old are you?</span>
          <input className="ct-input ct-input-age" inputMode="numeric" pattern="[0-9]*" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} autoFocus aria-invalid={!!errors.age} />
          {errors.age && <em>{errors.age}</em>}
        </label>
        <div className="ct-row-btns">
          <button type="button" className="ct-btn" onClick={onCancel}>
            Not now
          </button>
          <button className="ct-btn ct-btn-buy" disabled={!age}>
            Next
          </button>
        </div>
      </form>
    );

  if (step === 'check')
    return (
      <section className="ct-panel ct-entry">
        <h2 className="ct-pixel">Is this right?</h2>
        <p>We&apos;ll use this to reach you if you win. We don&apos;t send a code, so a typo means we can&apos;t reach you.</p>
        <p className="ct-readback">{f.contact.trim()}</p>
        {minor && (
          <p>
            Your parent or guardian: <b>{f.parentName.trim()}</b>, <b>{f.parentContact.trim()}</b>
          </p>
        )}
        <p>
          Your nickname on the leaderboard: <b>{f.nickname.trim()}</b>
        </p>
        {needsCheck && <Turnstile siteKey={status.turnstileSiteKey!} onToken={setToken} />}
        {serverErr && <p className="ct-error">{serverErr}</p>}
        <div className="ct-row-btns">
          <button className="ct-btn" onClick={() => setStep('form')}>
            Fix it
          </button>
          <button className="ct-btn ct-btn-buy" onClick={save} disabled={busy || (needsCheck && !token)} autoFocus>
            {busy ? 'Saving...' : 'Yes, save my entry'}
          </button>
        </div>
      </section>
    );

  const field = (k: keyof typeof f, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="ct-field">
      <span>{label}</span>
      <input className="ct-input" value={f[k] as string} onChange={(e) => set(k, e.target.value)} aria-invalid={!!errors[k]} {...props} />
      {errors[k] && <em>{errors[k]}</em>}
    </label>
  );
  const box = (k: 'parentOk' | 'agreeRules', label: React.ReactNode) => (
    <label className="ct-check">
      <input type="checkbox" checked={f[k]} onChange={(e) => set(k, e.target.checked)} aria-invalid={!!errors[k]} />
      <span>{label}</span>
      {errors[k] && <em>{errors[k]}</em>}
    </label>
  );

  return (
    <form
      className="ct-panel ct-entry"
      onSubmit={(e) => {
        e.preventDefault();
        if (validate()) setStep('check');
      }}
      noValidate
    >
      <h2 className="ct-pixel">Join the leaderboard</h2>
      <p className="ct-muted">We ask once. Only your nickname is ever shown.</p>
      {field('nickname', 'Nickname (shown on the leaderboard, not your real name)', { maxLength: 16, autoComplete: 'off', autoFocus: true })}
      {field('fullName', 'Your full name', { maxLength: 80, autoComplete: 'name' })}
      {field('contact', 'Your phone number or email', { maxLength: 120, autoComplete: 'email', inputMode: 'email' })}
      {minor && (
        <fieldset className="ct-parent">
          <legend>You are under 18, so we need a parent or guardian</legend>
          {field('parentName', "Parent or guardian's name", { maxLength: 80 })}
          {field('parentContact', 'Their phone number or email', { maxLength: 120, inputMode: 'email' })}
          {box('parentOk', 'My parent or guardian said I can enter')}
        </fieldset>
      )}
      {box(
        'agreeRules',
        <>
          I agree to the{' '}
          <a href={`${BASE}/compete/rules/`} target="_blank" rel="noreferrer">
            contest rules
          </a>
        </>,
      )}
      <p className="ct-muted">
        Your details are only used to reach you if you win and are deleted 30 days after prizes are paid. See the{' '}
        <a href={`${BASE}/privacy/`} target="_blank" rel="noreferrer">
          privacy policy
        </a>
        .
      </p>
      <div className="ct-row-btns">
        <button type="button" className="ct-btn" onClick={onCancel}>
          Not now
        </button>
        <button className="ct-btn ct-btn-buy">Continue</button>
      </div>
    </form>
  );
}

/** Cloudflare Turnstile, loaded only when this form is open. */
function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (t: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id: string | undefined;
    let off = false;
    const draw = () => {
      if (off || !el.current || !window.turnstile) return;
      id = window.turnstile.render(el.current, { sitekey: siteKey, callback: onToken, 'expired-callback': () => onToken(''), theme: 'light' });
    };
    if (window.turnstile) draw();
    else {
      let s = document.querySelector<HTMLScriptElement>('script[data-turnstile]');
      if (!s) {
        s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.dataset.turnstile = '1';
        document.head.appendChild(s);
      }
      s.addEventListener('load', draw);
    }
    return () => {
      off = true;
      if (id) window.turnstile?.remove(id);
    };
  }, [siteKey, onToken]);
  return <div ref={el} className="ct-turnstile" />;
}
