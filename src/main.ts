import { Capacitor } from '@capacitor/core';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { initMobileApi } from './mobile_api';

declare global {
  interface Window {
    __PC_QR__?: {
      startScan: (elementId: string, onSuccess: (raw: string) => void, onError?: (err: string) => void) => Promise<void>;
      stopScan: () => Promise<void>;
    };
  }
}

initMobileApi();

let activeScanner: Html5Qrcode | null = null;

window.__PC_QR__ = {
  startScan: async (elementId: string, onSuccess: (raw: string) => void, onError?: (err: string) => void) => {
    await window.__PC_QR__?.stopScan();
    try {
      if (window.__PC_NATIVE__?.ensureCameraPermission) {
        await window.__PC_NATIVE__.ensureCameraPermission();
      }
      const scanner = new Html5Qrcode(elementId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.DATA_MATRIX,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
        ],
        verbose: false,
      });
      activeScanner = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 12, qrbox: { width: 240, height: 180 } },
        (decodedText) => {
          const raw = String(decodedText || '').trim();
          if (raw) onSuccess(raw);
        },
        () => {},
      );
    } catch (err: any) {
      if (onError) onError(err?.message || 'Camera unavailable');
    }
  },
  stopScan: async () => {
    if (!activeScanner) return;
    const sc = activeScanner;
    activeScanner = null;
    try {
      await sc.stop();
    } catch {}
    try {
      sc.clear();
    } catch {}
  },
};

async function mountPreviewZipDownloader() {
  if (Capacitor.isNativePlatform()) return;
  try {
    const zipUrl = './downloads/pharmacare-pro-android-project.zip';
    const head = await fetch(zipUrl, { method: 'HEAD' });
    const ct = (head.headers.get('content-type') || '').toLowerCase();
    if (!head.ok || ct.includes('text/html')) return;

    const dock = document.createElement('div');
    dock.id = 'preview-zip-dock';

    const btn = document.createElement('button');
    btn.id = 'preview-zip-btn';
    btn.type = 'button';
    btn.textContent = '⬇️ Download Android Project (.zip)';
    btn.onclick = async () => {
      btn.disabled = true;
      btn.textContent = '⏳ Downloading...';
      try {
        const res = await fetch(zipUrl);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = 'pharmacare-pro-android-project.zip';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        btn.textContent = '✅ Downloaded ZIP';
        setTimeout(() => {
          btn.disabled = false;
          btn.textContent = '⬇️ Download Android Project (.zip)';
        }, 2500);
      } catch {
        btn.disabled = false;
        btn.textContent = '⬇️ Download Android Project (.zip)';
        window.open(zipUrl, '_blank');
      }
    };

    const closeBtn = document.createElement('button');
    closeBtn.id = 'preview-zip-close';
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.title = 'Close';
    closeBtn.onclick = () => dock.remove();

    dock.appendChild(btn);
    dock.appendChild(closeBtn);
    document.body.appendChild(dock);
  } catch {}
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { void mountPreviewZipDownloader(); });
} else {
  void mountPreviewZipDownloader();
}
