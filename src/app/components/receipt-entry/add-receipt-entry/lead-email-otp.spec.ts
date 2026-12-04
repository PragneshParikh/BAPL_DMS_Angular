import { AddReceiptEntry } from './add-receipt-entry';

function createComponentLogic(): AddReceiptEntry {
  const component = Object.create(AddReceiptEntry.prototype) as AddReceiptEntry;
  component.leadEmailOtp = '';
  component.leadOtpDigits = ['', '', '', '', '', ''];
  component.leadOtpEmail = '';
  component.leadEmailVerified = false;
  component.leadAccepted = false;
  return component;
}

describe('receipt lead email verification', () => {
  it('accepts a valid email address and rejects invalid values', () => {
    const component = createComponentLogic();

    expect(component.isValidLeadEmail('customer@example.com')).toBeTrue();
    expect(component.isValidLeadEmail('customer@')).toBeFalse();
    expect(component.isValidLeadEmail('')).toBeFalse();
  });

  it('accepts only a six-digit OTP', () => {
    const component = createComponentLogic();

    component.leadEmailOtp = '12345';
    expect(component.isLeadOtpValid()).toBeFalse();
    component.leadEmailOtp = '123456';
    expect(component.isLeadOtpValid()).toBeTrue();
    component.leadEmailOtp = '12a456';
    expect(component.isLeadOtpValid()).toBeFalse();
  });

  it('stores typed digits in the box that currently has focus', () => {
    const component = createComponentLogic();
    const event = new KeyboardEvent('keydown', { key: '7', cancelable: true });

    component.onLeadOtpKeydown(event, 0);

    expect(event.defaultPrevented).toBeTrue();
    expect(component.leadOtpDigits).toEqual(['7', '', '', '', '', '']);
    expect(component.leadEmailOtp).toBe('7');
  });

  it('distributes a pasted or autofilled six-digit code from the active box', () => {
    const component = createComponentLogic();
    const input = document.createElement('input');
    input.value = '123456';
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: input });

    component.onLeadOtpDigitInput(event, 0);

    expect(component.leadOtpDigits).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(component.leadEmailOtp).toBe('123456');
  });

  it('invalidates verification and acceptance when the email changes', () => {
    const component = createComponentLogic();
    component.leadOtpEmail = 'customer@example.com';
    component.leadEmailVerified = true;
    component.leadAccepted = true;

    component.onLeadEmailChange('other@example.com');

    expect(component.leadEmailVerified).toBeFalse();
    expect(component.leadAccepted).toBeFalse();
  });
});
