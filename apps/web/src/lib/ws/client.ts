/**
 * Cliente WebSocket nativo con reconexión (backoff exponencial + jitter).
 * Tras agotar los reintentos, el estado pasa a `degraded`: el consumidor debe
 * seguir mostrando la última información conocida en modo solo-lectura.
 */

export type SocialSocketState = 'connecting' | 'open' | 'reconnecting' | 'closed' | 'degraded';

export interface SocialSocketOptions<TEvent> {
  /** Valida/normaliza el payload recibido; devuelve null para descartarlo. */
  parseEvent: (raw: unknown) => TEvent | null;
  onEvent: (event: TEvent) => void;
  onStateChange?: (state: SocialSocketState) => void;
  /** Nº de reintentos antes de degradar a solo-lectura (por defecto 5). */
  maxRetries?: number;
  /** Backoff base en ms (por defecto 500). */
  baseDelayMs?: number;
  /** Techo del backoff en ms (por defecto 10000). */
  maxDelayMs?: number;
}

const DEFAULT_MAX_RETRIES = 5;
const DEFAULT_BASE_DELAY_MS = 500;
const DEFAULT_MAX_DELAY_MS = 10000;

export class SocialSocket<TEvent> {
  private socket: WebSocket | null = null;
  private retries = 0;
  private closedByUser = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private state: SocialSocketState = 'closed';

  private readonly maxRetries: number;
  private readonly baseDelayMs: number;
  private readonly maxDelayMs: number;

  constructor(
    private readonly url: string,
    private readonly options: SocialSocketOptions<TEvent>,
  ) {
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.baseDelayMs = options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
    this.maxDelayMs = options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
  }

  getState(): SocialSocketState {
    return this.state;
  }

  connect(): void {
    this.closedByUser = false;
    this.open();
  }

  private setState(state: SocialSocketState): void {
    this.state = state;
    this.options.onStateChange?.(state);
  }

  private open(): void {
    this.setState(this.retries === 0 ? 'connecting' : 'reconnecting');

    let socket: WebSocket;
    try {
      socket = new WebSocket(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;

    socket.addEventListener('open', () => {
      this.retries = 0;
      this.setState('open');
    });

    socket.addEventListener('message', (message: MessageEvent<string>) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(message.data);
      } catch {
        return;
      }
      const event = this.options.parseEvent(parsed);
      if (event) this.options.onEvent(event);
    });

    socket.addEventListener('close', () => {
      this.socket = null;
      if (!this.closedByUser) this.scheduleReconnect();
    });

    socket.addEventListener('error', () => {
      socket.close();
    });
  }

  private scheduleReconnect(): void {
    if (this.retries >= this.maxRetries) {
      this.setState('degraded');
      return;
    }
    this.retries += 1;
    const exponential = Math.min(this.maxDelayMs, this.baseDelayMs * 2 ** (this.retries - 1));
    const jitter = Math.random() * exponential * 0.2;
    this.reconnectTimer = setTimeout(() => this.open(), exponential + jitter);
  }

  /** Envía un payload JSON si la conexión está abierta; no-op en modo degradado. */
  send(data: unknown): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(data));
    return true;
  }

  close(): void {
    this.closedByUser = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.socket?.close();
    this.socket = null;
    this.setState('closed');
  }
}
