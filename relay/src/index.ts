import { DurableObject } from 'cloudflare:workers';
import { isLookName, LOOK_NAMES } from '../../src/character/looks';
import { FULL, PLACES, REPLACED, type Member, type Roster } from '../../src/net/roster';

interface Env { ROOMS: DurableObjectNamespace<Room> }

const LONGEST = 32_768;
const ID = /^[0-9a-f]{16,40}$/;
/** The published game, and the same game served from a computer at home. */
const HOME = /^(https:\/\/adamlindqvist\.github\.io|http:\/\/(localhost|127\.0\.0\.1|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+)(:\d+)?)$/;

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('SMASH! relay', { status: 426 });
    if (!HOME.test(request.headers.get('Origin') ?? '')) return new Response('Unknown origin', { status: 403 });
    if (url.pathname !== '/play' || !ID.test(url.searchParams.get('id') ?? '')) return new Response('Not found', { status: 404 });
    // For now there is a single room, and everybody ends up in it.
    return env.ROOMS.get(env.ROOMS.idFromName('everybody')).fetch(request);
  },
} satisfies ExportedHandler<Env>;

/**
 * The room. It knows who is there and passes on what they say, and nothing more. Everything it needs to
 * remember hangs on the connections themselves, so it may sleep between messages without losing anybody.
 */
export class Room extends DurableObject<Env> {
  constructor(state: DurableObjectState, env: Env) {
    super(state, env);
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request: Request): Promise<Response> {
    const id = new URL(request.url).searchParams.get('id')!;
    const { 0: client, 1: socket } = new WebSocketPair();
    // The same iPad again: its old connection is dead, even if nobody has noticed yet.
    for (const [old, member] of this.present()) if (member.id === id) this.leave(old, REPLACED);

    if (this.present().length >= PLACES) {
      socket.accept();
      socket.close(FULL, 'full');
      return new Response(null, { status: 101, webSocket: client });
    }
    this.ctx.acceptWebSocket(socket);
    socket.serializeAttachment({ id, look: null, since: 0, world: '' } satisfies Member);
    this.announce();
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): void {
    const me = socket.deserializeAttachment() as Member | null;
    if (!me) return;
    if (typeof message !== 'string' || message.length > LONGEST) return this.leave(socket, 1009);
    if (message.startsWith('{"t":"play"')) return this.play(socket, me, message);
    if (me.look) for (const [other, { look }] of this.present()) if (other !== socket && look) other.send(`${me.id}|${message}`);
  }

  webSocketClose(socket: WebSocket): void { this.gone(socket); }
  webSocketError(socket: WebSocket): void { this.gone(socket); }

  private play(socket: WebSocket, me: Member, message: string): void {
    let wish: { look?: unknown; world?: unknown };
    try { wish = JSON.parse(message); } catch { return; }
    const others = this.present().filter(([other]) => other !== socket).map(([, member]) => member);
    if (!isLookName(wish.look)) return;
    // Two of the same colour could not be told apart. Whoever came second gets another one; there are more colours than places.
    const taken = new Set(others.map((o) => o.look)), look = taken.has(wish.look) ? LOOK_NAMES.find((l) => !taken.has(l))! : wish.look;
    const since = me.since || Math.max(0, ...others.map((o) => o.since)) + 1;
    socket.serializeAttachment({ ...me, look, since, world: String(wish.world).slice(0, 32) } satisfies Member);
    this.announce();
  }

  private present(): [WebSocket, Member][] {
    return this.ctx.getWebSockets().filter((s) => s.readyState === WebSocket.OPEN)
      .map((s) => [s, s.deserializeAttachment() as Member | null] as const).filter((m): m is [WebSocket, Member] => m[1] !== null);
  }

  private announce(): void {
    const present = this.present(), members = present.map(([, m]) => m);
    const roster = JSON.stringify({ t: 'roster', members } satisfies Roster);
    for (const [socket] of present) socket.send(roster);
  }

  private leave(socket: WebSocket, code: number): void {
    const known = socket.deserializeAttachment() !== null;
    socket.serializeAttachment(null);
    socket.close(code);
    if (known && code === 1009) this.announce();
  }

  private gone(socket: WebSocket): void {
    if (socket.deserializeAttachment() === null) return;
    socket.serializeAttachment(null);
    this.announce();
  }
}
