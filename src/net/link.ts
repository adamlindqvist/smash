import { create } from 'zustand';
import type { LookName } from '../character/looks';
import { FULL, type Member, type Play, type Roster } from './roster';

interface LinkState {
  /** `open` means in touch with the relay, whether or not the friend is there. */
  status: 'off' | 'connecting' | 'open' | 'full';
  members: readonly Member[];
}
/** For the menu to look at. */
export const useLink = create<LinkState>(() => ({ status: 'off', members: [] }));

/** Seconds until the next attempt, longer and longer. */
const RETRY = [0.5, 1, 2, 4, 8, 15];
/** The relay answers a ping at once. Without a sign of life for this long the connection is dead. */
const PING_MS = 4000, DEAD_MS = 10_000;

/** Not crypto.randomUUID: that is missing when the page comes from a computer at home, without https. */
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * The line to the other iPads. It mends itself when the network fails, and hangs up while the iPad sleeps, so
 * that nobody stands frozen in the friend's town.
 */
export class Link {
  readonly id = newId();
  /** What somebody else says. */
  onMessage: ((from: string, text: string) => void) | null = null;

  private socket: WebSocket | null = null;
  private wanted = false;
  private play: Play | null = null;
  private failures = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private pulse: ReturnType<typeof setInterval> | undefined;
  private heard = 0;

  constructor(private readonly base: string) {
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.hangUp(); else this.connect(); });
    window.addEventListener('pagehide', () => this.hangUp());
    window.addEventListener('pageshow', () => this.connect());
    window.addEventListener('online', () => { this.failures = 0; this.connect(); });
  }

  get members(): readonly Member[] { return useLink.getState().members; }

  /** Goes to the room where everybody meets. */
  enter(): void {
    this.wanted = true;
    this.failures = 0;
    this.connect();
  }

  /** Until this is called he only looks on, to see which colour is taken. */
  begin(look: LookName, world: string): void {
    this.play = { t: 'play', look, world };
    this.send(JSON.stringify(this.play));
  }
  leave(): void { this.play = null; this.wanted = false; this.hangUp(); useLink.setState({ status: 'off' }); }

  send(text: string): void { if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(text); }

  private connect(): void {
    clearTimeout(this.retry);
    if (!this.wanted || this.socket || document.hidden) return;
    if (useLink.getState().status !== 'full') useLink.setState({ status: 'connecting' });
    const socket = this.socket = new WebSocket(`${this.base}/play?id=${this.id}`);
    this.heard = performance.now();
    this.pulse = setInterval(() => {
      if (performance.now() - this.heard > DEAD_MS) this.lost(socket);
      else if (socket.readyState === WebSocket.OPEN) socket.send('ping');
    }, PING_MS);
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.heard = performance.now();
      useLink.setState({ status: 'open' });
      if (this.play) this.send(JSON.stringify(this.play));
    };
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket || typeof data !== 'string') return;
      this.heard = performance.now();
      if (data === 'pong') return;
      if (!data.startsWith('{"t":"roster"')) {
        const bar = data.indexOf('|');
        if (bar > 0) this.onMessage?.(data.slice(0, bar), data.slice(bar + 1));
        return;
      }
      const { members } = JSON.parse(data) as Roster;
      this.failures = 0;
      useLink.setState({ members });
    };
    socket.onclose = ({ code }) => { if (this.socket === socket) this.lost(socket, code); };
  }

  private lost(socket: WebSocket, code = 0): void {
    if (this.socket !== socket) return;
    this.hangUp();
    useLink.setState({ status: code === FULL ? 'full' : 'connecting' });
    const wait = RETRY[Math.min(this.failures++, RETRY.length - 1)]!;
    this.retry = setTimeout(() => this.connect(), 1000 * (code === FULL ? 10 : wait));
  }

  private hangUp(): void {
    clearTimeout(this.retry);
    clearInterval(this.pulse);
    const { socket } = this;
    this.socket = null;
    socket?.close();
    useLink.setState({ members: [] });
  }
}
