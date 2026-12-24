'use client';
/**
 * What players see instead of a dead page: when the browser cannot draw 3D (some school computers
 * have it switched off), or when something in the game stops working.
 */
import { Component, type ReactNode } from 'react';
import { ORG_LOGO } from '../common';

let can: boolean | null = null;
/** Can this browser draw the 3D world? Checked once; three.js needs WebGL 2. */
export function canDraw3D(): boolean {
  if (can !== null) return can;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    can = !!gl;
    // Give the test drawing surface back: phones only allow a few at a time
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    can = false;
  }
  return can;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="trouble">
      <div className="trouble-card" role="alert">
        <img src={ORG_LOGO} alt="NextGen Knowledge" />
        <h1>{title}</h1>
        {children}
        <button type="button" className="btn primary" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    </main>
  );
}

export function No3DScreen() {
  return (
    <Card title="Fin City needs 3D graphics">
      <p>This browser has 3D graphics (WebGL) turned off, so the city can&apos;t be drawn.</p>
      <ul>
        <li>Close other tabs, then restart your browser.</li>
        <li>Update your browser. Chrome, Edge, Firefox and Safari all work.</li>
        <li>In the browser&apos;s settings, turn on &quot;Use graphics acceleration when available&quot;.</li>
        <li>On a school computer, ask a teacher, or try another device.</li>
      </ul>
    </Card>
  );
}

/** Last safety net around the whole game. Worlds are saved on the device, so a reload picks up again. */
export class GameBoundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch(error: Error) {
    console.error('Game crashed:', error);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <Card title="Something went wrong">
        <p>The game stopped working. Your worlds are saved on this device, so you can load the page again and carry on.</p>
      </Card>
    );
  }
}
