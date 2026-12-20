import { createContext, useContext } from 'react';
import type { Api } from './api';
import type { Toi } from './kieu';

export const ApiContext = createContext<{ api: Api; toi: Toi } | null>(null);
export function useUngDung() {
  const v = useContext(ApiContext);
  if (!v) throw new Error('Thiếu ApiContext');
  return v;
}
