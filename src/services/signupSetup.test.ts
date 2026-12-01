import { describe, expect, it } from 'vitest';
import { signupSetup } from './signupSetup';

const none = { storeName: '', phone: '', address: '' };

describe('signupSetup', () => {
  it('uses what sign-up typed on this device', () => {
    const setup = signupSetup(none, { storeName: 'Bakso Pak Kumis', phone: '0812 3456 7890', address: 'Jl. Melati 3' });
    expect(setup).toMatchObject({ storeName: 'Bakso Pak Kumis', phone: '0812 3456 7890', address: 'Jl. Melati 3', hasQris: true, hasTransfer: true });
  });

  it('prefers the account profile from the server', () => {
    const setup = signupSetup({ storeName: 'Kopi Senja', phone: '0813 1111 2222', address: '' }, { storeName: 'Lain', phone: '0899', address: 'X' });
    expect(setup).toMatchObject({ storeName: 'Kopi Senja', phone: '0813 1111 2222', address: '' });
  });

  it('keeps the typed contact when the server has the same store without contact', () => {
    const setup = signupSetup({ storeName: 'Kopi Senja', phone: '', address: '' }, { storeName: 'Kopi Senja', phone: '0813 1111 2222', address: 'Pasar Baru' });
    expect(setup).toMatchObject({ phone: '0813 1111 2222', address: 'Pasar Baru' });
  });

  it('asks the first-time journey when no store name is known', () => {
    expect(signupSetup(none, none)).toBeNull();
    expect(signupSetup(none, { storeName: '   ', phone: '0812', address: '' })).toBeNull();
  });
});
