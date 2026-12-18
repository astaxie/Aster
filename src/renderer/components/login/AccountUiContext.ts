import { ASTER_ACCOUNT_SERVICE } from '@shared/auth/accountService';
import { createContext } from 'react';

interface AccountUi {
  loginAllowed: boolean;
  openModelSettings?: () => void;
}

// Standalone windows have no settings modal of their own.
export const AccountUiContext = createContext<AccountUi>({
  loginAllowed: Boolean(ASTER_ACCOUNT_SERVICE),
});
