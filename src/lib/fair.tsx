import * as SecureStore from 'expo-secure-store';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { type StaffFair, useStaffFairs } from './staff';

// The fair the app is working on. Most staff work at one fair; anyone at more
// than one picks it in More → Switch fair. The choice is remembered on the phone.

const KEY = 'fcs-current-fair';

type FairValue = {
  fairs: StaffFair[];
  fair: StaffFair | null;
  orgId: string;
  loading: boolean;
  error: unknown;
  refetch: () => void;
  setFairId: (id: string) => void;
};

const FairContext = createContext<FairValue>({ fairs: [], fair: null, orgId: '', loading: true, error: null, refetch: () => {}, setFairId: () => {} });

export function FairProvider({ children, enabled = true }: { children: ReactNode; enabled?: boolean }) {
  const q = useStaffFairs(enabled);
  const [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => {
    SecureStore.getItemAsync(KEY).then((v) => v && setChosen(v)).catch(() => null);
  }, []);

  const value = useMemo<FairValue>(() => {
    const fairs = q.data || [];
    const fair = fairs.find((f) => f.id === chosen) || fairs[0] || null;
    return {
      fairs,
      fair,
      orgId: fair?.id || '',
      loading: q.isLoading,
      error: q.error,
      refetch: () => { q.refetch(); },
      setFairId: (id: string) => {
        setChosen(id);
        SecureStore.setItemAsync(KEY, id).catch(() => null);
      },
    };
  }, [q, chosen]);

  return <FairContext.Provider value={value}>{children}</FairContext.Provider>;
}

export const useFair = () => useContext(FairContext);
