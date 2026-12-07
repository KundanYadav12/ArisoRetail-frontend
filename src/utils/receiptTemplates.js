/**
 * Extensible Receipt Template Registry
 *
 * Each template entry provides:
 * - id: unique template key ('standard' | 'compact_mrp' | ...)
 * - name: display title in Admin -> Receipt & GST Settings
 * - description: short summary shown on selector card
 * - isRasterEscPos: whether ESC/POS printing uses raster image bands (GS v 0 0)
 * - renderers: { renderHtml, renderCanvas?, renderEscPos? }
 */

export function formatCompactDateTime(dateVal) {
  const d = dateVal ? new Date(dateVal) : new Date();
  if (isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getFullYear());
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}-${mm}-${yyyy} ${hh}:${min}:${ss}`;
}

export function formatCompactPaymentMode(order = {}) {
  const pd = order.payment_details;
  if (pd) {
    try {
      const parsed = typeof pd === 'string' ? JSON.parse(pd) : pd;
      if (Array.isArray(parsed) && parsed.length > 0) {
        const parts = parsed
          .filter(p => p && (p.mode || p.method) && parseFloat(p.amount || 0) > 0)
          .map(p => `${String(p.mode || p.method).toUpperCase()}: ${parseFloat(p.amount).toFixed(0)}`);
        if (parts.length > 0) return parts.join(' / ');
      }
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const entries = Object.entries(parsed).filter(([, v]) => parseFloat(v || 0) > 0);
        if (entries.length > 0) {
          return entries.map(([k, v]) => `${k.toUpperCase()}: ${parseFloat(v).toFixed(0)}`).join(' / ');
        }
      }
    } catch (_) { }
  }
  const raw = String(order.payment_mode || 'CASH').toUpperCase();
  if (['DUE', 'UDHAR', 'CREDIT'].includes(raw)) return 'CREDIT';
  return raw;
}

export function computeCompactReceiptData(order = {}, items = [], restaurant = {}, settings = {}) {
  const s = settings || {};
  const storeName = (s.restaurant_name || restaurant?.name || 'RETAIL STORE').trim();
  const phone = (s.phone || restaurant?.phone || '').trim();
  const address = (s.address || restaurant?.address || '').trim();
  const showAddress = s.show_address === undefined ? true : Boolean(Number(s.show_address));
  const showMrpSavings = s.show_mrp_savings === undefined ? true : Boolean(Number(s.show_mrp_savings));
  const showThankYou = Boolean(Number(s.show_thank_you || 0));
  const showGstSummary = Boolean(Number(s.show_gst_summary || 0));
  const gstEnabled = s.gst_enabled === undefined ? true : Boolean(Number(s.gst_enabled));
  const gstNumber = (s.gst_number || restaurant?.gst_number || '').trim();

  const taxAmount = parseFloat(order.tax_amount || 0) || 0;
  const discountAmount = parseFloat(order.discount_amount || 0) || 0;
  const totalAmount = parseFloat(order.total_amount || 0) || 0;
  const isGstTaxInvoice = gstEnabled && !!gstNumber && (taxAmount > 0 || order.tax_invoice_type === 'TAX_INVOICE');
  const includeGstBlock = showGstSummary || isGstTaxInvoice;

  let totalQty = 0;
  let mrpSavings = 0;

  const normalizedItems = (items || []).map((item, idx) => {
    const price = parseFloat(item.price ?? item.unit_price ?? 0) || 0;
    const isWeight = Boolean(item.is_weight_based);
    const weightVal = parseFloat(item.item_weight || 0) || 0;
    const qtyNum = isWeight ? (weightVal > 0 ? weightVal : 1) : (parseFloat(item.quantity ?? item.qty ?? 1) || 1);
    totalQty += isWeight ? 1 : qtyNum;

    const rawMrp = item.mrp !== undefined && item.mrp !== null && item.mrp !== '' ? parseFloat(item.mrp) : NaN;
    const effectiveMrp = !isNaN(rawMrp) && rawMrp > 0 ? rawMrp : price;
    if (effectiveMrp > price) {
      mrpSavings += (effectiveMrp - price) * qtyNum;
    }

    const lineTotal = item.total_price !== undefined && item.total_price !== null
      ? parseFloat(item.total_price)
      : price * qtyNum;

    const isOpenItem = Boolean(item.is_open_item);
    const code = isOpenItem ? '' : String(item.item_code || item.sku || item.barcode || '').trim();
    const qtyDisplay = isWeight
      ? `${qtyNum.toFixed(3)} ${item.weight_unit || 'kg'}`
      : (Number.isInteger(qtyNum) ? String(qtyNum) : qtyNum.toFixed(2));

    return {
      sn: idx + 1,
      name: String(item.name || item.item_name || 'Item'),
      code,
      qtyDisplay,
      mrpDisplay: effectiveMrp.toFixed(2),
      amountDisplay: lineTotal.toFixed(2)
    };
  });

  return {
    storeName,
    phone,
    address: showAddress ? address : '',
    gstNumber,
    includeGstBlock,
    taxType: order.tax_type || 'intra',
    taxAmount,
    discountAmount,
    totalAmount,
    totalQty: Number.isInteger(totalQty) ? String(totalQty) : totalQty.toFixed(2),
    mrpSavings,
    showMrpSavings,
    showThankYou,
    thankYouMessage: (s.thank_you_message || 'Thank You! Visit Again.').trim(),
    billNo: order.unique_order_number || (order.id ? `ORD-${order.id}` : 'TEST-999'),
    dtStr: formatCompactDateTime(order.created_at),
    paymentLabel: formatCompactPaymentMode(order),
    items: normalizedItems
  };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateCompactHtmlReceipt(order, items, restaurant, settings = {}, is2Inch = false) {
  const data = computeCompactReceiptData(order, items, restaurant, settings);
  const containerMaxWidth = is2Inch ? '46mm' : '70mm';
  const baseFont = is2Inch ? '9.5px' : '11px';
  const titleFont = is2Inch ? '13.5px' : '16px';
  const totalFont = is2Inch ? '13px' : '15.5px';

  const rowsHtml = data.items.map(it => `
    <tr>
      <td style="border:1px solid #000; padding:2px 2px; text-align:center; vertical-align:top;">${it.sn}</td>
      <td style="border:1px solid #000; padding:2px 3px; text-align:left; vertical-align:top; word-break:break-word; overflow-wrap:anywhere; font-weight:700;">${escapeHtml(it.name)}</td>
      <td style="border:1px solid #000; padding:2px 2px; text-align:center; vertical-align:top; word-break:break-all;">${escapeHtml(it.code)}</td>
      <td style="border:1px solid #000; padding:2px 2px; text-align:right; vertical-align:top; white-space:nowrap;">${escapeHtml(it.qtyDisplay)}</td>
      <td style="border:1px solid #000; padding:2px 2px; text-align:right; vertical-align:top; white-space:nowrap;">${it.mrpDisplay}</td>
      <td style="border:1px solid #000; padding:2px 3px; text-align:right; vertical-align:top; white-space:nowrap; font-weight:700;">${it.amountDisplay}</td>
    </tr>
  `).join('');

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Compact MRP Bill - ${escapeHtml(data.billNo)}</title>
      <style>
        @page { margin: 0; size: ${is2Inch ? '58mm' : '80mm'} auto; }
        body {
          font-family: 'Segoe UI', 'Nirmala UI', Arial, sans-serif;
          width: ${containerMaxWidth};
          margin: 0 auto;
          padding: 4px 2px;
          font-size: ${baseFont};
          line-height: 1.25;
          color: #000;
          background: #fff;
        }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      </style>
    </head>
    <body>
      <div style="text-align:center; margin-bottom:4px;">
        <div style="font-size:${titleFont}; font-weight:800; text-decoration:underline;">${escapeHtml(data.storeName)}</div>
        ${data.phone ? `<div style="font-size:${is2Inch ? '8.5px' : '10px'}; font-weight:600; margin-top:1px;">Mob: ${escapeHtml(data.phone)}</div>` : ''}
        ${data.address ? `<div style="font-size:${is2Inch ? '8.5px' : '9.5px'}; margin-top:1px;">${escapeHtml(data.address)}</div>` : ''}
        ${data.includeGstBlock && data.gstNumber ? `<div style="font-size:${is2Inch ? '8.5px' : '9.5px'}; font-weight:700; margin-top:1px;">GSTIN: ${escapeHtml(data.gstNumber)}</div>` : ''}
      </div>
      <div style="display:flex; justify-content:space-between; font-size:${is2Inch ? '8.5px' : '10px'}; font-weight:700; margin-bottom:3px; gap:4px;">
        <span>No: ${escapeHtml(data.billNo)}</span>
        <span style="text-align:right;">Dt: ${escapeHtml(data.dtStr)}</span>
      </div>
      <table>
        <thead>
          <tr>
            <th style="border:1px solid #000; padding:2px 1px; width:7%; text-align:center;">Sn</th>
            <th style="border:1px solid #000; padding:2px 3px; width:31%; text-align:left;">Particulars</th>
            <th style="border:1px solid #000; padding:2px 1px; width:14%; text-align:center;">Code</th>
            <th style="border:1px solid #000; padding:2px 2px; width:16%; text-align:right; white-space:nowrap;">Qty</th>
            <th style="border:1px solid #000; padding:2px 2px; width:14%; text-align:right; white-space:nowrap;">M.R.P.</th>
            <th style="border:1px solid #000; padding:2px 2px; width:18%; text-align:right; white-space:nowrap;">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      ${data.discountAmount > 0 ? `
        <div style="display:flex; justify-content:space-between; font-size:${is2Inch ? '8.5px' : '10px'}; margin-top:3px;">
          <span>Discount:</span>
          <span>-Rs. ${data.discountAmount.toFixed(2)}</span>
        </div>
      ` : ''}
      ${data.includeGstBlock && data.taxAmount > 0 ? `
        <div style="display:flex; justify-content:space-between; font-size:${is2Inch ? '8.5px' : '10px'}; margin-top:2px;">
          <span>${data.taxType === 'inter' ? 'IGST:' : 'CGST + SGST:'}</span>
          <span>${data.taxType === 'inter' ? `Rs. ${data.taxAmount.toFixed(2)}` : `Rs. ${(data.taxAmount / 2).toFixed(2)} + ${(data.taxAmount / 2).toFixed(2)}`}</span>
        </div>
      ` : ''}
      <div style="display:flex; justify-content:space-between; align-items:baseline; border-bottom:1.5px solid #000; padding:4px 0 3px 0; margin-top:2px;">
        <span style="font-size:${totalFont}; font-weight:900;">Total:</span>
        <span style="font-size:${is2Inch ? '8.5px' : '10px'}; font-weight:800;">${escapeHtml(data.paymentLabel)} | Qty: ${escapeHtml(data.totalQty)}</span>
        <span style="font-size:${totalFont}; font-weight:900;">${data.totalAmount.toFixed(2)}</span>
      </div>
      ${data.showMrpSavings && data.mrpSavings > 0.009 ? `
        <div style="text-align:center; font-weight:800; margin-top:3px;">You Saved (Rs.): ${data.mrpSavings.toFixed(2)}</div>
      ` : ''}
      ${data.showThankYou && data.thankYouMessage ? `
        <div style="text-align:center; font-weight:700; font-size:${is2Inch ? '8.5px' : '10px'}; margin-top:3px;">${escapeHtml(data.thankYouMessage)}</div>
      ` : ''}
    </body>
    </html>
  `;
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text || '').trim().split(/\s+/);
  const lines = [];
  let current = '';

  const pushBrokenWord = (word) => {
    let chunk = '';
    for (const ch of word) {
      if (ctx.measureText(chunk + ch).width > maxWidth && chunk.length > 0) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    if (chunk) current = chunk;
  };

  for (const word of words) {
    if (!word) continue;
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = '';
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        pushBrokenWord(word);
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export function renderCompactReceiptCanvas(order, items, restaurant, settings = {}, is2Inch = false) {
  if (typeof document === 'undefined') return null;
  const width = is2Inch ? 384 : 576;
  const padX = is2Inch ? 4 : 8;
  const usableW = width - padX * 2;
  const data = computeCompactReceiptData(order, items, restaurant, settings);

  const fontTitle = is2Inch ? 18 : 24;
  const fontBase = is2Inch ? 12 : 15;
  const fontSmall = is2Inch ? 11 : 13;
  const fontTotal = is2Inch ? 17 : 22;
  const fontFamily = '"Segoe UI", "Nirmala UI", Arial, sans-serif';

  const colWidths = is2Inch
    ? [24, 136, 48, 46, 56, 66] // sum = 376
    : [34, 214, 76, 68, 78, 90]; // sum = 560

  const colX = [padX];
  for (let i = 0; i < colWidths.length; i++) colX.push(colX[i] + colWidths[i]);

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = width;
  measureCanvas.height = 100;
  const mCtx = measureCanvas.getContext('2d');

  // Pre-compute wrapped lines & row heights
  const lineH = is2Inch ? 15 : 19;
  mCtx.font = `700 ${fontBase}px ${fontFamily}`;
  const rowMetas = data.items.map(it => {
    const wrapped = wrapCanvasText(mCtx, it.name, colWidths[1] - 8);
    const rowH = Math.max(is2Inch ? 22 : 26, wrapped.length * lineH + 6);
    return { ...it, wrapped, rowH };
  });

  mCtx.font = `500 ${fontSmall}px ${fontFamily}`;
  const addrLines = data.address ? wrapCanvasText(mCtx, data.address, usableW) : [];

  // Calculate total canvas height
  let totalH = is2Inch ? 10 : 14;
  totalH += fontTitle + 6;
  if (data.phone) totalH += fontSmall + 4;
  totalH += addrLines.length * (fontSmall + 3);
  if (data.includeGstBlock && data.gstNumber) totalH += fontSmall + 4;
  totalH += (is2Inch ? 16 : 20) + 6; // Bill No/Dt line
  const headerH = is2Inch ? 22 : 26;
  totalH += headerH;
  rowMetas.forEach(r => { totalH += r.rowH; });
  if (data.discountAmount > 0) totalH += fontSmall + 8;
  if (data.includeGstBlock && data.taxAmount > 0) totalH += fontSmall + 8;
  totalH += fontTotal + 16; // Total footer
  if (data.showMrpSavings && data.mrpSavings > 0.009) totalH += fontBase + 8;
  if (data.showThankYou && data.thankYouMessage) totalH += fontSmall + 8;
  totalH += is2Inch ? 14 : 18;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, totalH);
  ctx.fillStyle = '#000000';
  ctx.strokeStyle = '#000000';
  ctx.textBaseline = 'alphabetic';

  let y = is2Inch ? 10 : 14;

  // Store name: bold + underlined
  y += fontTitle;
  ctx.font = `800 ${fontTitle}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText(data.storeName, width / 2, y);
  const titleMetrics = ctx.measureText(data.storeName);
  const ulHalf = Math.min(usableW / 2, titleMetrics.width / 2);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - ulHalf, y + 3);
  ctx.lineTo(width / 2 + ulHalf, y + 3);
  ctx.stroke();
  y += 6;

  if (data.phone) {
    y += fontSmall + 3;
    ctx.font = `600 ${fontSmall}px ${fontFamily}`;
    ctx.fillText(`Mob: ${data.phone}`, width / 2, y);
  }
  if (addrLines.length > 0) {
    ctx.font = `500 ${fontSmall}px ${fontFamily}`;
    addrLines.forEach(al => {
      y += fontSmall + 3;
      ctx.fillText(al, width / 2, y);
    });
  }
  if (data.includeGstBlock && data.gstNumber) {
    y += fontSmall + 3;
    ctx.font = `700 ${fontSmall}px ${fontFamily}`;
    ctx.fillText(`GSTIN: ${data.gstNumber}`, width / 2, y);
  }

  y += is2Inch ? 15 : 19;
  ctx.font = `700 ${fontSmall}px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.fillText(`No: ${data.billNo}`, padX, y);
  ctx.textAlign = 'right';
  ctx.fillText(`Dt: ${data.dtStr}`, width - padX, y);
  y += 6;

  // Table header
  const tableTop = y;
  y += headerH;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(padX + usableW, y);
  ctx.stroke();

  const headers = ['Sn', 'Particulars', 'Code', 'Qty', 'M.R.P.', 'Amount'];
  const aligns = ['center', 'left', 'center', 'right', 'right', 'right'];
  ctx.font = `800 ${fontSmall}px ${fontFamily}`;
  headers.forEach((h, c) => {
    ctx.textAlign = aligns[c];
    let tx = colX[c] + 4;
    if (aligns[c] === 'center') tx = colX[c] + colWidths[c] / 2;
    else if (aligns[c] === 'right') tx = colX[c + 1] - 4;
    ctx.fillText(h, tx, tableTop + headerH - 7);
  });

  // Table rows
  ctx.lineWidth = 1;
  rowMetas.forEach(r => {
    const rowTop = y;
    ctx.font = `600 ${fontSmall}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(r.sn), colX[0] + colWidths[0] / 2, rowTop + lineH);

    ctx.font = `700 ${fontBase}px ${fontFamily}`;
    ctx.textAlign = 'left';
    r.wrapped.forEach((line, li) => {
      ctx.fillText(line, colX[1] + 4, rowTop + lineH + li * lineH);
    });

    if (r.code) {
      ctx.font = `500 ${fontSmall - 1}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(r.code.slice(0, is2Inch ? 7 : 10), colX[2] + colWidths[2] / 2, rowTop + lineH);
    }

    ctx.font = `600 ${fontSmall}px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText(r.qtyDisplay, colX[4] - 3, rowTop + lineH);
    ctx.fillText(r.mrpDisplay, colX[5] - 3, rowTop + lineH);

    ctx.font = `700 ${fontBase}px ${fontFamily}`;
    ctx.fillText(r.amountDisplay, colX[6] - 3, rowTop + lineH);

    y += r.rowH;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(padX + usableW, y);
    ctx.stroke();
  });

  const tableBottom = y;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(padX, tableTop, usableW, tableBottom - tableTop);
  ctx.lineWidth = 1;
  for (let c = 1; c < colX.length - 1; c++) {
    ctx.beginPath();
    ctx.moveTo(colX[c], tableTop);
    ctx.lineTo(colX[c], tableBottom);
    ctx.stroke();
  }

  if (data.discountAmount > 0) {
    y += fontSmall + 6;
    ctx.font = `600 ${fontSmall}px ${fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillText('Discount:', padX, y);
    ctx.textAlign = 'right';
    ctx.fillText(`-Rs. ${data.discountAmount.toFixed(2)}`, width - padX, y);
  }

  if (data.includeGstBlock && data.taxAmount > 0) {
    y += fontSmall + 6;
    ctx.font = `600 ${fontSmall}px ${fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillText(data.taxType === 'inter' ? 'IGST:' : 'CGST + SGST:', padX, y);
    ctx.textAlign = 'right';
    const taxStr = data.taxType === 'inter'
      ? `Rs. ${data.taxAmount.toFixed(2)}`
      : `Rs. ${(data.taxAmount / 2).toFixed(2)} + ${(data.taxAmount / 2).toFixed(2)}`;
    ctx.fillText(taxStr, width - padX, y);
  }

  // Footer Total
  y += fontTotal + 10;
  ctx.font = `800 ${fontTotal}px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.fillText('Total:', padX, y);

  ctx.font = `800 ${fontSmall}px ${fontFamily}`;
  ctx.fillText(`${data.paymentLabel} | Qty: ${data.totalQty}`, padX + (is2Inch ? 60 : 88), y);

  ctx.font = `800 ${fontTotal}px ${fontFamily}`;
  ctx.textAlign = 'right';
  ctx.fillText(data.totalAmount.toFixed(2), width - padX, y);

  y += 6;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(padX + usableW, y);
  ctx.stroke();

  if (data.showMrpSavings && data.mrpSavings > 0.009) {
    y += fontBase + 6;
    ctx.font = `800 ${fontBase}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(`You Saved (Rs.): ${data.mrpSavings.toFixed(2)}`, width / 2, y);
  }

  if (data.showThankYou && data.thankYouMessage) {
    y += fontSmall + 6;
    ctx.font = `700 ${fontSmall}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(data.thankYouMessage, width / 2, y);
  }

  return canvas;
}

export function canvasToEscPosRaster(canvas, options = {}) {
  if (!canvas) return '';
  const { feedLinesAfter = 3, cutPaper = true } = options;
  const width = canvas.width;
  const height = canvas.height;
  const widthBytes = Math.ceil(width / 8);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, width, height).data;

  let cmd = '\x1B@\x1Ba\x01'; // ESC @ + Center align
  const SLICE_HEIGHT = 256;

  for (let sliceY = 0; sliceY < height; sliceY += SLICE_HEIGHT) {
    const sliceH = Math.min(SLICE_HEIGHT, height - sliceY);
    const xL = String.fromCharCode(widthBytes % 256);
    const xH = String.fromCharCode(Math.floor(widthBytes / 256));
    const yL = String.fromCharCode(sliceH % 256);
    const yH = String.fromCharCode(Math.floor(sliceH / 256));

    cmd += '\x1Dv0\x00' + xL + xH + yL + yH;

    for (let r = 0; r < sliceH; r++) {
      const gy = sliceY + r;
      for (let cb = 0; cb < widthBytes; cb++) {
        let byteVal = 0;
        for (let bit = 0; bit < 8; bit++) {
          const gx = cb * 8 + bit;
          if (gx < width) {
            const idx = (gy * width + gx) * 4;
            const lum = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
            if (imgData[idx + 3] > 30 && lum < 170) {
              byteVal |= (1 << (7 - bit));
            }
          }
        }
        cmd += String.fromCharCode(byteVal);
      }
    }
  }

  if (feedLinesAfter > 0) {
    cmd += '\x1Bd' + String.fromCharCode(Math.min(10, feedLinesAfter));
  }
  cmd += '\x1B@'; // Reset
  if (cutPaper) {
    cmd += '\x1DVB\x00'; // GS V 66 0 (Cut)
  }
  return cmd;
}

export const RECEIPT_TEMPLATES = {
  standard: {
    id: 'standard',
    name: 'Standard (Default)',
    description: 'Classic detailed thermal receipt with logo, itemized list, GST breakup & QR code.',
    isRasterEscPos: false
  },
  compact_mrp: {
    id: 'compact_mrp',
    name: 'Compact MRP Bill (Optional)',
    description: 'Ruled table (Sn | Particulars | Code | Qty | M.R.P. | Amount) with bold Total footer.',
    isRasterEscPos: true,
    renderHtml: generateCompactHtmlReceipt,
    renderCanvas: renderCompactReceiptCanvas,
    renderEscPosRaster: (order, items, restaurant, settings, is2Inch) => {
      const canvas = renderCompactReceiptCanvas(order, items, restaurant, settings, is2Inch);
      return canvasToEscPosRaster(canvas, { feedLinesAfter: 3, cutPaper: true });
    }
  }
};

export function getReceiptTemplate(formatId) {
  return RECEIPT_TEMPLATES[formatId] || RECEIPT_TEMPLATES.standard;
}

export function listReceiptTemplates() {
  return Object.values(RECEIPT_TEMPLATES);
}

