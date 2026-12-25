// Halaman contoh tidak punya server: klien data diganti benda kosong, jadi tidak ada permintaan jaringan.
const kosong: unknown = new Proxy(function () { /* kosong */ }, { get: (_t, k) => (k === 'then' || typeof k === 'symbol' ? undefined : kosong), apply: () => kosong });
export const createClient = () => kosong;
export class FunctionsHttpError extends Error {}
export class FunctionsRelayError extends Error {}
export class FunctionsFetchError extends Error {}
