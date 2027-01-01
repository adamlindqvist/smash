// Storage can be switched off, and then nothing is remembered from one time to the next.
export const load = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const save = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* it still works for this round */ } };
