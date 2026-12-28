declare module 'cloudflare:workers' {
  export class DurableObject<Env = unknown> {
    protected ctx: unknown;
    protected env: Env;
    constructor(ctx: unknown, env: Env);
  }
}

declare class WebSocketPair {
  0: WebSocket;
  1: WebSocket;
}
