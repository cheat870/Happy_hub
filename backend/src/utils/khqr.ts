/**
 * EMVCo / KHQR (Bakong) QR Payload Generator
 * Conforms to NBC KHQR Specification
 */

function formatTlv(tag: string, value: string): string {
  const len = value.length.toString().padStart(2, '0');
  return `${tag}${len}${value}`;
}

export function crc16(data: string): string {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface KhqrOptions {
  bakongAccount: string; // e.g. 'sopheapsocheat@aba' or 'sopheapsocheat'
  merchantName: string;  // 'sopheapsocheat'
  merchantCity?: string; // 'Phnom Penh'
  amount: number;        // e.g. 1.00, 5.00, 10.00
  currency?: 'USD' | 'KHR';
  billNumber: string;    // Order ID
}

export function generateKhqrPayload(opts: KhqrOptions): string {
  const currencyCode = opts.currency === 'KHR' ? '116' : '840';
  const amountStr = opts.amount.toFixed(2);
  const city = opts.merchantCity || 'Phnom Penh';

  // Tag 29: Merchant Account Info for Bakong
  const subTag00 = formatTlv('00', opts.bakongAccount);
  const tag29 = formatTlv('29', subTag00);

  // Tag 62: Additional Data Field (Bill Number / Order Reference)
  const subTag01 = formatTlv('01', opts.billNumber.slice(0, 25));
  const tag62 = formatTlv('62', subTag01);

  // Build raw payload without CRC
  const raw =
    formatTlv('00', '01') + // Format Indicator
    formatTlv('01', '12') + // Dynamic QR
    tag29 +
    formatTlv('52', '5999') + // MCC
    formatTlv('53', currencyCode) +
    formatTlv('54', amountStr) +
    formatTlv('58', 'KH') +
    formatTlv('59', opts.merchantName) +
    formatTlv('60', city) +
    tag62 +
    '6304';

  const checksum = crc16(raw);
  return `${raw}${checksum}`;
}
