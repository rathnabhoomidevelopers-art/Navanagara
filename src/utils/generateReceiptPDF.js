import {
  renderReceiptPdf,
  numberToWords,
  formatReceiptDate,
} from "../components/ReceiptTemplate";
import { getAuthToken } from "./auth";
/**
 * generateReceiptPDF
 *
 * Strategy:
 *   1. NEW receipts — calls backend /receipts/:id/download which returns
 *      the Cloudinary URL → downloads the exact PDF that was generated & emailed
 *   2. OLD receipts (no pdfUrl in DB) — re-generates on the fly using the same
 *      ReceiptForm layout via html2canvas + jsPDF
 */

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:3001";

// ─── Helpers for fallback re-generation ──────────────────────────────────────

// ─── Rebuild the layout of receipts saved before the "layout" snapshot ───────
// Same item list and fixed membership amounts as the Receipt form.
const PAYMENT_ITEMS = [
  "Share",
  "Membership Fee",
  "Admission Fee",
  "Share Fee",
  "Deposits",
  "Down Payment",
  "1st Installment",
  "2nd Installment",
  "3rd Installment",
  "Penalty",
  "Miscellaneous",
];
const MEMBERSHIP_BREAKDOWN = {
  Share: 2000,
  "Membership Fee": 200,
  "Admission Fee": 150,
  "Share Fee": 150,
};
const TOTAL_MEMBERSHIP_FEE = 2500;

const splitList = (v) =>
  String(v || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * Works out the printed rows of an older receipt from what the record keeps:
 * item names (paymenttype), total (amountpaid), mode, bank and transaction IDs.
 * Per-item amounts are not stored, so they are only filled in when they can be
 * worked out exactly: membership items have fixed amounts, and at most ONE other
 * item gets "total − membership". Otherwise the items are shown as one combined
 * row with the total (never a guessed split).
 */
export const layoutFromRecord = (receipt, address = "") => {
  const total = parseFloat(receipt.amountpaid) || 0;
  const names = splitList(receipt.paymenttype);
  const txnText = String(receipt.transactionid || "");
  // Receipts since the "For: item" change store IDs as "ID (Item), ID (Item)"
  const taggedFormat = /\([^)]+\)/.test(txnText);
  // Older receipts listed the membership parts one by one (Share, Admission Fee, ...)
  const partsListed = names.some(
    (n) => n !== "Membership Fee" && MEMBERSHIP_BREAKDOWN[n] !== undefined,
  );
  // Since the 12 Dec 2026 update, "Membership Fee" on a receipt means all four
  // parts together (₹2,500)
  const createdAt = new Date(receipt.createdAt || receipt.date || 0);
  const combinedFormat =
    !partsListed && (taggedFormat || createdAt >= new Date("2026-12-12"));

  // Fixed amounts
  const fixed = {};
  if (!combinedFormat) {
    names.forEach((n) => {
      if (MEMBERSHIP_BREAKDOWN[n] !== undefined) fixed[n] = MEMBERSHIP_BREAKDOWN[n];
    });
  } else if (names.includes("Membership Fee")) {
    fixed["Membership Fee"] = TOTAL_MEMBERSHIP_FEE; // combined row
  }
  const unknown = names.filter((n) => fixed[n] === undefined);
  const knownSum = Object.values(fixed).reduce((a, b) => a + b, 0);
  const amounts = { ...fixed };
  let exact = names.length > 0;
  // Before 12 Dec 2026 a member's first receipt could add the ₹2,500 membership
  // automatically without listing it → the split can't be known
  if (
    !combinedFormat &&
    receipt.is_new_user &&
    !names.some((n) => MEMBERSHIP_BREAKDOWN[n] !== undefined)
  ) {
    exact = false;
  }
  if (unknown.length === 1) {
    const rest = total - knownSum;
    if (rest > 0) amounts[unknown[0]] = rest;
    else exact = false;
  } else if (unknown.length > 1 || Math.abs(knownSum - total) > 0.5) {
    exact = false;
  }

  // Transaction IDs per item ("ID (Item)") or one ID for every row
  const txnFor = (name) => {
    if (!taggedFormat) return txnText;
    const ids = [];
    const re = /([^,(]+?)\s*\(([^)]+)\)/g;
    let m;
    while ((m = re.exec(txnText))) if (m[2].trim() === name) ids.push(m[1].trim());
    return ids.join(", ");
  };
  const modes = splitList(receipt.paymentmode);
  const banks = splitList(receipt.bank);
  const branches = splitList(receipt.branch);
  const one = (list) => (list.length <= 1 ? list[0] || "" : list.join(", "));
  const row = (name, amount) => {
    const mode = one(modes) || receipt.paymentmode || "";
    const cash = mode.toLowerCase() === "cash";
    return {
      name,
      paymentMode: mode,
      bank: cash ? "" : one(banks),
      branch: cash ? "" : one(branches),
      transactionId: cash ? "" : txnFor(name) || (taggedFormat ? "" : txnText),
      amount,
    };
  };

  if (!exact) {
    // Amount split unknown → one combined row and one combined particular
    const label = names.join(", ") || "Amount Paid";
    return {
      address,
      rows: [{ ...row(label, total), transactionId: one(modes).toLowerCase() === "cash" ? "" : txnText }],
      particulars: [{ name: label, amount: total }],
      total,
      rebuilt: true,
    };
  }

  // Top table: membership parts shown together as one "Membership Fee" row
  const membershipTotal = Object.keys(MEMBERSHIP_BREAKDOWN).reduce(
    (sum, n) => sum + (!combinedFormat ? amounts[n] || 0 : 0),
    0,
  );
  const rows = [];
  if (!combinedFormat && membershipTotal > 0) {
    if (membershipTotal > 0) rows.push(row("Membership Fee", membershipTotal));
    names
      .filter((n) => MEMBERSHIP_BREAKDOWN[n] === undefined)
      .forEach((n) => rows.push(row(n, amounts[n])));
  } else {
    names.forEach((n) => rows.push(row(n, amounts[n])));
  }

  // Particulars: the full item list, like the Receipt form
  const membershipCombined = combinedFormat && names.includes("Membership Fee");
  const particulars = PAYMENT_ITEMS.map((n) => {
    let amount = null;
    if (MEMBERSHIP_BREAKDOWN[n] !== undefined) {
      if (membershipCombined) amount = MEMBERSHIP_BREAKDOWN[n];
      else if (amounts[n] !== undefined) amount = amounts[n];
    } else if (amounts[n] !== undefined) {
      amount = amounts[n];
    }
    return { name: n, amount };
  });
  const advances = names.filter((n) => /^Booking Advance/.test(n));
  (advances.length ? advances : ["Booking Advance"]).forEach((n) =>
    particulars.push({ name: n, amount: amounts[n] ?? null }),
  );

  return { address, rows, particulars, total, rebuilt: true };
};

// ─── Edits made in the Receipts list ─────────────────────────────────────────
// The saved rows are what was printed. If Bank / Branch / Payment Mode /
// Transaction ID was changed in the Receipts list afterwards, put the new
// values on the rows. A field that still matches what was saved is left alone.
const joinUnique = (list) => [...new Set(list.filter(Boolean))].join(", ");
const isCashRow = (r) => String(r.paymentMode || "").toLowerCase() === "cash";

// One value → every row; one value per row (same count) → row by row;
// anything else → the whole text on every row.
const spread = (rows, value, key, skipCash) => {
  const list = splitList(value);
  const target = rows
    .map((_, i) => i)
    .filter((i) => !skipCash || !isCashRow(rows[i]));
  if (list.length > 1 && list.length === target.length) {
    target.forEach((i, k) => (rows[i][key] = list[k]));
  } else {
    const v = list.join(", ");
    target.forEach((i) => (rows[i][key] = v));
  }
};

export const applyRecordEdits = (layout, receipt) => {
  const rows = layout.rows.map((r) => ({ ...r }));
  const changed = (value, saved) =>
    value !== undefined && value !== null && String(value).trim() !== saved;

  if (changed(receipt.paymentmode, joinUnique(rows.map((r) => r.paymentMode))))
    spread(rows, receipt.paymentmode, "paymentMode", false);
  if (changed(receipt.bank, joinUnique(rows.map((r) => r.bank))))
    spread(rows, receipt.bank, "bank", true);
  if (changed(receipt.branch, joinUnique(rows.map((r) => r.branch))))
    spread(rows, receipt.branch, "branch", true);

  const savedTxn = joinUnique(
    rows.filter((r) => r.transactionId).map((r) => `${r.transactionId} (${r.name})`),
  );
  if (changed(receipt.transactionid, savedTxn)) {
    const t = String(receipt.transactionid);
    if (/\([^)]+\)/.test(t)) {
      // "ID (Item), ID (Item)" → each row gets the IDs for its item
      const pairs = [];
      const re = /([^,(]+?)\s*\(([^)]+)\)/g;
      let m;
      while ((m = re.exec(t))) pairs.push([m[1].trim(), m[2].trim()]);
      rows.forEach((r) => {
        r.transactionId = pairs
          .filter(([, item]) => item === r.name)
          .map(([id]) => id)
          .join(", ");
      });
    } else {
      spread(rows, t, "transactionId", true);
    }
  }
  // Cash rows never show a bank, branch or transaction ID
  rows.forEach((r) => {
    if (isCashRow(r)) {
      r.bank = "";
      r.branch = "";
      r.transactionId = "";
    }
  });
  return { ...layout, rows };
};

// ─── Main export ──────────────────────────────────────────────────────────────

export const generateReceiptPDF = async (receipt) => {
  const projectPart = (receipt.projectname || "").replace(/[^a-zA-Z0-9]/g, "_");
  const seniorityPart = (receipt.seniority_no || "").replace(/[^a-zA-Z0-9]/g, "_");
  const receiptPart = (receipt.receipt_no || "draft").replace(/[^a-zA-Z0-9]/g, "_");
  const filename = `${projectPart}_${seniorityPart}_${receiptPart}.pdf`;

  // ── Strategy 1: Backend proxy-streams the PDF — no Cloudinary 401 issues ────
  try {
    const token =
      localStorage.getItem("memberToken") ||
      getAuthToken();

    const res = await fetch(`${API_BASE}/receipts/${receipt._id}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (res.ok) {
      const contentType = res.headers.get("Content-Type") || "";

      if (contentType.includes("application/pdf")) {
        // ✅ Backend streamed the PDF directly — download it as a blob
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        return; // ✅ exact original PDF downloaded
      }

      // Fallback: backend returned JSON with pdfUrl (old behaviour)
      const data = await res.json();
      if (data.success && data.pdfUrl) {
        const a = document.createElement("a");
        a.href = data.pdfUrl;
        a.download = filename;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
    }
    // 404 = no pdfUrl stored (old receipt) → fall through to regenerate
  } catch (err) {
    console.warn(
      "Backend PDF fetch failed, falling back to re-generate:",
      err.message,
    );
  }

  // ── Strategy 2: Re-generate on the fly (edited receipts, or no stored PDF) ──
  // Receipts saved before the "layout" snapshot get their rows worked out from
  // the record, plus the member's address, so they keep the full receipt layout.
  if (receipt.layout && Array.isArray(receipt.layout.rows) && receipt.layout.rows.length) {
    receipt = { ...receipt, layout: applyRecordEdits(receipt.layout, receipt) };
  } else {
    let address = "";
    try {
      const res = await fetch(`${API_BASE}/members`);
      const data = await res.json();
      const member = (data.data || []).find(
        (m) =>
          String(m.seniority_no || "").trim().toUpperCase() ===
          String(receipt.seniority_no || "").trim().toUpperCase(),
      );
      address = member?.permanentaddress || member?.correspondenceaddress || "";
    } catch (err) {
      console.warn("Could not load member address for receipt:", err.message);
    }
    receipt = { ...receipt, layout: layoutFromRecord(receipt, address) };
  }

  // Rebuild with the SAME template and PDF steps as the Receipt form, using the
  // current details from the receipt record (date, name, seniority no., ...)
  const L = receipt.layout;
  const total = Number(L.total) || parseFloat(receipt.amountpaid) || 0;
  const dimension =
    receipt.sitedimension && receipt.sitedimension !== "N/A"
      ? receipt.sitedimension
      : "";
  const pdf = await renderReceiptPdf({
    receiptNo: receipt.receipt_no || "",
    date: formatReceiptDate(receipt.date),
    receivedFrom: receipt.name || "",
    address: L.address || "",
    amountInWords: numberToWords(Math.floor(total)),
    projectType: receipt.projectname || "",
    seniorityNumber: receipt.seniority_no || "",
    siteDimension: dimension,
    rows: L.rows,
    particulars: L.particulars,
    total,
  });
  pdf.save(filename);
};