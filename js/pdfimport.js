// Grundriss-Import: PDF (über pdf.js) oder Bild
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
let lib;

async function loadLib() {
  if (!lib) {
    lib = await import(PDFJS);
    // Worker von fremdem Origin (CDN) über ein Blob-Modul starten
    try {
      const blob = new Blob([`import "${WORKER}";`], { type: 'text/javascript' });
      lib.GlobalWorkerOptions.workerPort = new Worker(URL.createObjectURL(blob), { type: 'module' });
    } catch {
      lib.GlobalWorkerOptions.workerSrc = WORKER;
    }
  }
  return lib;
}

export async function openPdf(buffer) {
  const pdfjs = await loadLib();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  return doc;
}

/** Rendert eine Seite als Bild. Liefert src (dataURL), Pixelmaße und Seitenmaße in mm. */
export async function renderPdfPage(doc, pageNo, maxPx = 5000) {
  const page = await doc.getPage(pageNo);
  const vp1 = page.getViewport({ scale: 1 }); // 1 Einheit = 1/72 Zoll
  const scale = Math.min(maxPx / Math.max(vp1.width, vp1.height), 8);
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const src = canvas.toDataURL('image/jpeg', 0.9);
  return {
    src, pxW: canvas.width, pxH: canvas.height,
    mmW: (vp1.width / 72) * 25.4, mmH: (vp1.height / 72) * 25.4,
  };
}

export function imageSize(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = rej;
    img.src = src;
  });
}
