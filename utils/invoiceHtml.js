/**
 * Invoice HTML preview generator.
 * Produces a full self-contained HTML string (no external dependencies, inline
 * styles only) that mirrors the PDF invoice layout.
 */

'use strict';

/**
 * Format a number as a currency string.
 * @param {number} value
 * @param {string} currency
 */
const fmt = (value, currency = 'INR') =>
  `${currency} ${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Generate a fully self-contained HTML invoice string.
 *
 * @param {Object} payment   - Payment document (may be a Mongoose doc or plain object)
 * @param {Object} client    - Client document (name, email, address, gstNumber)
 * @param {Object} caseDoc   - Case document (caseNumber)
 * @param {Object} settings  - Settings document (company info, bank, colors, etc.)
 * @returns {string}         - Full HTML string
 */
const generateInvoiceHtml = (payment, client, caseDoc, settings) => {
  const s = settings || {};
  const p = payment || {};
  const c = client || {};

  const primaryColor   = s.primaryColor   || '#1a365d';
  const companyName    = s.companyName    || 'EuProximaX';
  const companyAddress = s.companyAddress || '';
  const companyGST     = s.companyGST     || '';
  const companyLogo    = s.companyLogo    || '';

  const bankName       = s.bankName       || '';
  const accountHolder  = s.accountHolder  || '';
  const accountNumber  = s.accountNumber  || '';
  const ifscCode       = s.ifscCode       || '';
  const upiId          = s.upiId          || '';
  const paymentTerms   = s.paymentTerms   || 'Payment due within 30 days of invoice date';
  const additionalTerms = s.additionalTerms || '';

  const invoiceNumber  = p.invoiceNumber  || '';
  const invoicedAt     = p.invoicedAt     ? new Date(p.invoicedAt).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
  const dueDate        = p.dueDate        ? new Date(p.dueDate).toLocaleDateString('en-IN')    : '';
  const currency       = p.currency       || 'INR';
  const gstPercent     = p.gstPercent     ?? 18;
  const reverseCharge  = p.reverseCharge  || false;
  const sacCode        = p.sacCode        || '';
  const placeOfSupply  = p.placeOfSupply  || '';
  const caseNumber     = caseDoc?.caseNumber || '';

  // ---- Line items ----
  const hasLineItems = Array.isArray(p.lineItems) && p.lineItems.length > 0;

  let subtotal = 0;
  let lineRowsHtml = '';

  if (hasLineItems) {
    lineRowsHtml = p.lineItems.map((item, idx) => {
      const lineAmt = Number(item.amount || (item.quantity * item.unitPrice) || 0);
      subtotal += lineAmt;
      return `
        <tr style="background:${idx % 2 === 0 ? '#f9fafb' : '#ffffff'}">
          <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;">${item.description || ''}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:center;">${item.hsnCode || ''}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:center;">${Number(item.quantity || 1)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;">${fmt(item.unitPrice, currency)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;">${fmt(lineAmt, currency)}</td>
        </tr>`;
    }).join('');
  } else {
    const label = p.milestoneLabel || p.type || 'Service';
    const baseAmt = Number(p.amount || 0);
    subtotal = baseAmt;
    lineRowsHtml = `
      <tr style="background:#f9fafb">
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;">${label}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:center;"></td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:center;">1</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;">${fmt(baseAmt, currency)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;text-align:right;">${fmt(baseAmt, currency)}</td>
      </tr>`;
  }

  const gstAmount  = Number(p.gstAmount  ?? Math.round(subtotal * (gstPercent / 100) * 100) / 100);
  const totalAmount = Number(p.totalAmount ?? Math.round((subtotal + gstAmount) * 100) / 100);

  // ---- Totals sub-table ----
  const reverseChargeRow = reverseCharge
    ? `<tr>
        <td colspan="4" style="padding:6px 12px;text-align:right;font-size:12px;color:#b91c1c;">
          * Reverse Charge Applicable (buyer is liable to pay GST)
        </td>
       </tr>`
    : '';

  const placeOfSupplyRow = placeOfSupply
    ? `<tr>
        <td colspan="3" style="padding:4px 12px;text-align:right;font-size:13px;color:#374151;">Place of Supply:</td>
        <td style="padding:4px 12px;text-align:right;font-size:13px;">${placeOfSupply}</td>
        <td></td>
       </tr>`
    : '';

  const sacCodeRow = sacCode
    ? `<tr>
        <td colspan="3" style="padding:4px 12px;text-align:right;font-size:13px;color:#374151;">SAC Code:</td>
        <td style="padding:4px 12px;text-align:right;font-size:13px;">${sacCode}</td>
        <td></td>
       </tr>`
    : '';

  // ---- Logo HTML ----
  const logoHtml = companyLogo
    ? `<img src="${companyLogo}" alt="${companyName} logo" style="max-height:56px;max-width:160px;object-fit:contain;display:block;"/>`
    : '';

  // ---- Payment info section ----
  const hasPaymentInfo = bankName || accountHolder || accountNumber || ifscCode || upiId;
  const paymentInfoHtml = hasPaymentInfo ? `
    <div style="margin-top:28px;">
      <h3 style="color:${primaryColor};font-size:14px;margin:0 0 10px;border-bottom:2px solid ${primaryColor};padding-bottom:4px;">Payment Information</h3>
      <table style="width:100%;font-size:13px;border-collapse:collapse;">
        ${bankName       ? `<tr><td style="padding:4px 8px;color:#6b7280;width:160px;">Bank Name</td><td style="padding:4px 8px;">${bankName}</td></tr>` : ''}
        ${accountHolder  ? `<tr><td style="padding:4px 8px;color:#6b7280;">Account Holder</td><td style="padding:4px 8px;">${accountHolder}</td></tr>` : ''}
        ${accountNumber  ? `<tr><td style="padding:4px 8px;color:#6b7280;">Account Number</td><td style="padding:4px 8px;">${accountNumber}</td></tr>` : ''}
        ${ifscCode       ? `<tr><td style="padding:4px 8px;color:#6b7280;">IFSC Code</td><td style="padding:4px 8px;">${ifscCode}</td></tr>` : ''}
        ${upiId          ? `<tr><td style="padding:4px 8px;color:#6b7280;">UPI ID</td><td style="padding:4px 8px;">${upiId}</td></tr>` : ''}
      </table>
    </div>` : '';

  // ---- Additional terms ----
  const additionalTermsHtml = additionalTerms
    ? `<p style="margin:8px 0 0;font-size:13px;color:#374151;">${additionalTerms}</p>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>Invoice ${invoiceNumber}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 14px; color: #1f2937; background: #f3f4f6; }
    .page { max-width: 860px; margin: 24px auto; background: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,0.10); }
    table { border-collapse: collapse; }
  </style>
</head>
<body>
<div class="page">

  <!-- Header -->
  <div style="background:${primaryColor};padding:28px 36px;display:flex;justify-content:space-between;align-items:center;">
    <div>
      ${logoHtml}
      <div style="color:#ffffff;font-size:22px;font-weight:700;margin-top:${companyLogo ? '8px' : '0'};">${companyName}</div>
    </div>
    <div style="text-align:right;">
      <div style="color:#e2e8f0;font-size:28px;font-weight:700;letter-spacing:1px;">INVOICE</div>
      ${invoiceNumber ? `<div style="color:#93c5fd;font-size:15px;margin-top:4px;"># ${invoiceNumber}</div>` : ''}
    </div>
  </div>

  <!-- Meta row: dates + case -->
  <div style="background:${primaryColor}22;padding:14px 36px;display:flex;gap:32px;flex-wrap:wrap;">
    <div>
      <span style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.5px;">Invoice Date</span>
      <div style="font-weight:600;margin-top:2px;">${invoicedAt}</div>
    </div>
    ${dueDate ? `
    <div>
      <span style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.5px;">Due Date</span>
      <div style="font-weight:600;margin-top:2px;color:#b91c1c;">${dueDate}</div>
    </div>` : ''}
    ${caseNumber ? `
    <div>
      <span style="font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.5px;">Case</span>
      <div style="font-weight:600;margin-top:2px;">${caseNumber}</div>
    </div>` : ''}
  </div>

  <!-- Bill To / From -->
  <div style="display:flex;gap:0;padding:28px 36px 20px;border-bottom:1px solid #e5e7eb;">
    <div style="flex:1;padding-right:24px;">
      <h3 style="color:${primaryColor};font-size:12px;text-transform:uppercase;letter-spacing:.6px;margin-bottom:10px;">Bill To</h3>
      <div style="font-weight:700;font-size:15px;">${c.name || ''}</div>
      ${c.email   ? `<div style="color:#6b7280;margin-top:4px;">${c.email}</div>` : ''}
      ${c.address ? `<div style="color:#374151;margin-top:4px;white-space:pre-line;">${c.address}</div>` : ''}
      ${c.gstNumber ? `<div style="margin-top:6px;font-size:12px;color:#6b7280;">GSTIN: <span style="color:#111827;font-weight:600;">${c.gstNumber}</span></div>` : ''}
    </div>
    <div style="flex:1;padding-left:24px;border-left:1px solid #e5e7eb;">
      <h3 style="color:${primaryColor};font-size:12px;text-transform:uppercase;letter-spacing:.6px;margin-bottom:10px;">From</h3>
      <div style="font-weight:700;font-size:15px;">${companyName}</div>
      ${companyAddress ? `<div style="color:#374151;margin-top:4px;white-space:pre-line;">${companyAddress}</div>` : ''}
      ${companyGST ? `<div style="margin-top:6px;font-size:12px;color:#6b7280;">GSTIN: <span style="color:#111827;font-weight:600;">${companyGST}</span></div>` : ''}
    </div>
  </div>

  <!-- Line items table -->
  <div style="padding:24px 36px 0;overflow-x:auto;">
    <table style="width:100%;min-width:560px;">
      <thead>
        <tr style="background:${primaryColor};color:#ffffff;">
          <th style="padding:10px 12px;text-align:left;font-size:13px;">Description</th>
          <th style="padding:10px 12px;text-align:center;font-size:13px;">HSN/SAC</th>
          <th style="padding:10px 12px;text-align:center;font-size:13px;">Qty</th>
          <th style="padding:10px 12px;text-align:right;font-size:13px;">Unit Price</th>
          <th style="padding:10px 12px;text-align:right;font-size:13px;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${lineRowsHtml}
      </tbody>
    </table>
  </div>

  <!-- Totals -->
  <div style="padding:0 36px 24px;overflow-x:auto;">
    <table style="width:100%;min-width:560px;">
      <tbody>
        ${placeOfSupplyRow}
        ${sacCodeRow}
        <tr>
          <td colspan="3" style="padding:10px 12px;text-align:right;color:#374151;">Subtotal:</td>
          <td style="padding:10px 12px;text-align:right;">${fmt(subtotal, currency)}</td>
          <td style="width:0;"></td>
        </tr>
        <tr>
          <td colspan="3" style="padding:6px 12px;text-align:right;color:#374151;">GST (${gstPercent}%)${reverseCharge ? ' *' : ''}:</td>
          <td style="padding:6px 12px;text-align:right;">${fmt(gstAmount, currency)}</td>
          <td></td>
        </tr>
        ${reverseChargeRow}
        <tr style="background:${primaryColor}11;">
          <td colspan="3" style="padding:12px 12px;text-align:right;font-weight:700;font-size:15px;color:${primaryColor};">Total:</td>
          <td style="padding:12px 12px;text-align:right;font-weight:700;font-size:15px;color:${primaryColor};">${fmt(totalAmount, currency)}</td>
          <td></td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- Payment information -->
  <div style="padding:0 36px 24px;">
    ${paymentInfoHtml}
  </div>

  <!-- Terms -->
  <div style="padding:0 36px 28px;">
    <h3 style="color:${primaryColor};font-size:14px;margin:0 0 10px;border-bottom:2px solid ${primaryColor};padding-bottom:4px;">Terms &amp; Conditions</h3>
    <p style="font-size:13px;color:#374151;">${paymentTerms}</p>
    ${additionalTermsHtml}
  </div>

  <!-- Footer -->
  <div style="background:#f9fafb;padding:16px 36px;text-align:center;border-top:1px solid #e5e7eb;">
    <p style="font-size:12px;color:#6b7280;">This is a computer generated invoice. No signature required.</p>
  </div>

</div>
</body>
</html>`;
};

/**
 * Async variant — fetches Settings from DB first, then calls generateInvoiceHtml.
 *
 * @param {Object} payment  - Payment document
 * @param {Object} client   - Client document
 * @param {Object} caseDoc  - Case document
 * @returns {Promise<string>}
 */
const generateInvoiceHtmlWithSettings = async (payment, client, caseDoc) => {
  const Settings = require('../models/Settings');
  const settings = await Settings.findOne().lean();
  return generateInvoiceHtml(payment, client, caseDoc, settings);
};

module.exports = { generateInvoiceHtml, generateInvoiceHtmlWithSettings };
