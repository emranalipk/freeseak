/* v1.16.11 — Document Picture-in-Picture ambient types (MDN: the
   Document PiP API ships in Chrome/Edge desktop and Firefox desktop 151+;
   not yet in TypeScript's lib.dom — declared here, feature-detected at
   runtime, and only ever called behind a user gesture). */
export {};

declare global {
  interface Window {
    readonly documentPictureInPicture?: {
      requestWindow(_options?: {
        width?: number;
        height?: number;
        disallowReturnToOpener?: boolean;
      }): Promise<Window>;
    };
  }
}
