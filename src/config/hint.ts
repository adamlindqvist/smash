import { create } from 'zustand';

/** What the big button would do if it were pressed now, for the picture on it. */
export const useHint = create<{ lift: boolean }>(() => ({ lift: false }));
