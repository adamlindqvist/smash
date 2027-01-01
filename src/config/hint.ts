import { create } from 'zustand';

/** What the big button would do if it were pressed now, for the picture on it: lift a friend, or in hide and seek find him. */
export const useHint = create<{ lift: boolean; find: boolean }>(() => ({ lift: false, find: false }));
