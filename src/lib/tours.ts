import { ROUTES } from '../constants';
import { t } from '../i18n';

/**
 * Coach-mark tours of the setup guide (ADR-034). A step points at a real element by CSS selector and moves on when
 * the merchant does the thing (taps the element, or the next screen shows up), or on "Lanjut".
 */
export type TourId = 'product' | 'payments' | 'register' | 'sale';

export interface TourStep {
  /** CSS selector of the element to light up; absent for a closing card in the middle of the screen. */
  target?: string;
  title: string;
  body: string;
  /** `tap`: tapping the target moves on. `next`: only the "Lanjut" button. */
  advance: 'tap' | 'next';
  /** Moves on by itself as soon as this selector is on screen (the next screen opened). */
  doneWhen?: string;
  /** With `advance: 'tap'`: the tap moves the tour on but never reaches the app (the practice sale is never paid). */
  blocksTap?: true;
  /** The practice sale's closing card (dims the screen). */
  isPracticeEnd?: true;
}

export interface Tour {
  id: TourId;
  name: string;
  /** Page the tour starts on. */
  route: string;
  steps: TourStep[];
}

const tour = (id: TourId, name: string, route: string, steps: TourStep[]): Tour => ({ id, name, route, steps });

export const TOURS: Record<TourId, Tour> = {
  product: tour('product', t('Tambah produk pertama'), ROUTES.products, [
    { target: '[data-tour="add-product"]', title: t('Mulai dari sini'), body: t('Ketuk Produk untuk membuka formulir produk baru.'), advance: 'tap', doneWhen: '#product-name' },
    { target: '#product-name', title: t('Nama produk'), body: t('Tulis seperti di papan menu, mis. Bakso Urat.'), advance: 'next' },
    { target: '#base-price', title: t('Harga jual'), body: t('Harga untuk pembeli. Harga per mode penjualan bisa diatur di bawahnya.'), advance: 'next' },
    { target: '[data-tour="product-save"]', title: t('Simpan'), body: t('Produk langsung muncul di Kasir. Foto, varian, dan stok boleh nanti.'), advance: 'tap' },
  ]),
  payments: tour('payments', t('Atur cara pembayaran'), `${ROUTES.settings}?tab=payments`, [
    { target: '[data-tour="qris-upload"]', title: t('Gambar QRIS toko'), body: t('Unggah screenshot QRIS dari bank atau aplikasi merchant. Pelanggan memindainya saat membayar.'), advance: 'next' },
    { target: '[data-tour="add-method"]', title: t('Cara bayar lain'), body: t('Tambahkan e-wallet atau cara lain yang Anda terima. Tunai selalu ada.'), advance: 'next' },
  ]),
  register: tour('register', t('Buka kasir'), ROUTES.pos, [
    { target: '[data-tour="open-register"]', title: t('Buka kasir hari ini'), body: t('Sebelum jualan, catat uang yang ada di laci.'), advance: 'tap', doneWhen: '#opening-cash' },
    { target: '#opening-cash', title: t('Modal awal'), body: t('Hitung uang di laci, termasuk uang kembalian. Boleh Rp0.'), advance: 'next' },
    { target: '[data-tour="open-register-submit"]', title: t('Selesai'), body: t('Saat tutup kasir nanti, Pikul menghitung uang yang seharusnya ada.'), advance: 'tap' },
  ]),
  sale: tour('sale', t('Transaksi latihan'), ROUTES.pos, [
    { target: '[data-tour="product-tile"]', title: t('Ketuk menu yang dibeli'), body: t('Menu masuk ke keranjang. Ketuk lagi untuk menambah jumlah.'), advance: 'tap' },
    { target: '[data-tour="pay"]', title: t('Lanjut ke Bayar'), body: t('Total pesanan ada di sini. Ketuk untuk membayar.'), advance: 'next', doneWhen: '[data-tour="payment-confirm"]' },
    { target: '[data-tour="payment-confirm"]', title: t('Terima pembayaran'), body: t('Pilih cara bayar, lalu ketuk tombol ini. Ini latihan: pembayarannya tidak diproses dan tidak ada yang tersimpan.'), advance: 'tap', blocksTap: true },
    { title: t('Latihan selesai'), body: t('Saat jualan sungguhan, tombol tadi menyimpan penjualan dan menampilkan struk. Latihan ini tidak tercatat: ketuk Selesai dan keranjangnya dikosongkan.'), advance: 'next', isPracticeEnd: true },
  ]),
};
