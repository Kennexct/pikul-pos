import { Image as ImageIcon, Mail, MessageCircle, Printer } from 'lucide-react';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { canShareFiles, downloadBlob } from '../../lib/export/deliver';
import { buildReceiptDoc } from '../../lib/receiptDoc';
import { receiptFileName, receiptPng } from '../../lib/receiptImage';
import { buildReceiptMessage, buildReceiptText, whatsAppShareUrl } from '../../lib/receiptText';
import { markShared, receiptUrl } from '../../services/receiptShare';
import type { Customer, Order, Refund, Store } from '../../types';
import { btnTile } from '../ui/styles';
import { EmailReceiptSheet } from './EmailReceiptSheet';
import { useReceiptShare } from './useReceiptShare';
import { t } from '../../i18n';

interface ReceiptShareActionsProps {
  order: Order;
  store: Store;
  cashierName: string;
  refunds?: readonly Refund[];
  customer?: Customer | null;
  printLabel: string;
}

const canShareImage = () => {
  if (!canShareFiles()) return false;
  try {
    return navigator.canShare({ files: [new File([''], 'probe.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
};

/**
 * Print, WhatsApp, Email and image buttons under a receipt (ADR-028). WhatsApp opens the customer's own chat with
 * a short message and the web receipt link when the store is signed in; otherwise the full text receipt as before.
 */
export function ReceiptShareActions({ order, store, cashierName, refunds = [], customer, printLabel }: ReceiptShareActionsProps) {
  const share = useReceiptShare(order.id);
  const [isEmailOpen, setIsEmailOpen] = useState(false);
  const [isImageBusy, setIsImageBusy] = useState(false);
  const phone = customer && !customer.deletedAt ? customer.phone : undefined;
  const link = receiptUrl(share.token);
  const isOnline = typeof navigator === 'undefined' || navigator.onLine;
  const message = share.isLinkable ? buildReceiptMessage(order, store, link, isOnline) : buildReceiptText(order, store);
  const isShareable = canShareImage();
  const hasEmail = share.isLinkable && share.isEmailAvailable;
  const imageLabel = isShareable ? t('Bagikan gambar') : t('Simpan gambar');

  const sendImage = async () => {
    setIsImageBusy(true);
    try {
      const blob = await receiptPng(buildReceiptDoc(order, store, cashierName, refunds));
      const fileName = receiptFileName(order.receiptNo);
      if (!isShareable) {
        downloadBlob(blob, fileName);
        return;
      }
      if (share.isLinkable) void markShared(order.id, share.token, cashierName);
      const file = new File([blob], fileName, { type: 'image/png' });
      await navigator.share({ files: [file], text: share.isLinkable ? t('Struk {0} · {1}', order.receiptNo, link) : t('Struk {0}', order.receiptNo) });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast.error(t('Gambar struk tidak bisa dibuat.'));
    } finally {
      setIsImageBusy(false);
    }
  };

  return (
    <>
      <div className={`grid gap-2 ${hasEmail ? 'grid-cols-4' : 'grid-cols-3'}`}>
        <button type="button" onClick={() => window.print()} className={btnTile}>
          <Printer aria-hidden size={18} /> <span className="max-w-full truncate">{printLabel}</span>
        </button>
        <a
          href={whatsAppShareUrl(message, phone)}
          target="_blank"
          rel="noopener noreferrer"
          title={phone ? t('Kirim struk ke WhatsApp pelanggan') : t('Bagikan struk lewat WhatsApp')}
          onClick={() => {
            if (share.isLinkable) void markShared(order.id, share.token, cashierName);
          }}
          className={btnTile}
        >
          <MessageCircle aria-hidden size={18} /> <span className="max-w-full truncate">{t('WhatsApp')}</span>
        </a>
        {hasEmail && (
          <button type="button" onClick={() => setIsEmailOpen(true)} className={btnTile}>
            <Mail aria-hidden size={18} /> <span className="max-w-full truncate">{t('Email')}</span>
          </button>
        )}
        <button
          type="button"
          disabled={isImageBusy}
          aria-label={imageLabel}
          onClick={() => void sendImage()}
          className={btnTile}
        >
          <ImageIcon aria-hidden size={18} />
          {/* A quarter-width tile fits one word; the full label is the accessible name. */}
          <span aria-hidden className="max-w-full truncate">{t('Gambar')}</span>
        </button>
      </div>
      {isEmailOpen && (
        <EmailReceiptSheet order={order} token={share.token} cashierName={cashierName} customer={customer ?? null} onClose={() => setIsEmailOpen(false)} />
      )}
    </>
  );
}
