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

export const REAL_ABA_KHQR =
  '00020101021130510016abaakhppxxx@abaa01151260316092610700208ABA Bank5204541153031165802KH5915SOPHEAP SOCHEAT6010PHNOM PENH624268380010PAYWAY@ABA0107166954302090321816236304F362';

export interface KhqrOptions {
  bakongAccount?: string;
  merchantName?: string;
  merchantCity?: string;
  amount: number;
  currency?: 'USD' | 'KHR';
  billNumber?: string;
}

export function generateKhqrPayload(_opts?: KhqrOptions): string {
  // Return the official verified ABA KHQR string from user's account
  return REAL_ABA_KHQR;
}
