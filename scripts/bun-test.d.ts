declare module "bun:test" {
  export const mock: { module: (_path: string, _factory: () => unknown) => void };
}
