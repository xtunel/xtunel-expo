import { ChildProcess } from "child_process";

/**
 * xtunel-expo — drop-in replacement for `@expo/ngrok`, backed by the xtunel CLI.
 * Mirrors the subset of the @expo/ngrok API that Expo's CLI consumes.
 */
declare module "xtunel-expo" {
  namespace Xtunel {
    type Protocol = "http" | "https";

    interface Options {
      [customOption: string]: any;
      /** Only "http"/"https" is supported. */
      proto?: Protocol;
      /** Port or address to forward to (xtunel forwards to 127.0.0.1:<port>). */
      addr?: string | number;
      /** Alias of `addr`. */
      port?: string | number;
      /** Subdomain to bind (must be allocated to your account; else auto-assigned). */
      subdomain?: string;
      /** A full hostname; its first DNS label is used as the `subdomain`. */
      hostname?: string;
      /**
       * Ignored. This is Expo's ngrok credential and is deliberately not passed
       * to xtunel — xtunel authenticates with its own `xtk_` token from the
       * XTUNEL_API_KEY / XTUNEL_TOKEN env or a prior `xtunel login`.
       */
      authtoken?: string;
      /** Self-hosted agent endpoint host:port. */
      server?: string;
      /** Capture metadata only (no request bodies). */
      prod?: boolean;
      /** Called with each raw line the CLI emits. */
      onLogEvent?: (message: string) => any;
      /** Called when the tunnel connects or drops. */
      onStatusChange?: (status: "connected" | "closed") => any;
    }
  }

  /** Open a tunnel; resolves to the public URL (https://<sub>.xtunel.online). */
  export function connect(options?: number | string | Xtunel.Options): Promise<string>;
  /** Stop one tunnel by URL, or all of them if no URL is given. */
  export function disconnect(url?: string): Promise<void>;
  /** Kill all tunnels / child processes. */
  export function kill(): Promise<void>;
  /** Store a tunnel token to use for subsequent connects. */
  export function authtoken(token: string | Xtunel.Options): Promise<void>;
  /** The first active tunnel URL, or null. */
  export function getUrl(): string | null;
  /** Always null — xtunel has no local control API. */
  export function getApi(): null;
  /** The active xtunel child process, or null. */
  export function getActiveProcess(): ChildProcess | null;
  /** The xtunel CLI version. */
  export function getVersion(): Promise<string>;

  export class NgrokClientError extends Error {}
}
