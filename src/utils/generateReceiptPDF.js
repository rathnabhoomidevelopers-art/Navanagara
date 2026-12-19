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

const numberToWords = (num) => {
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];
  const teens = [
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  if (!num || num === 0) return "Zero";
  const c = (n) => {
    if (n === 0) return "";
    if (n < 10) return ones[n];
    if (n < 20) return teens[n - 10];
    if (n < 100)
      return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    return (
      ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + c(n % 100) : "")
    );
  };
  if (num < 1000) return c(num);
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const rem = num % 1000;
  let r = "";
  if (crore) r += c(crore) + " Crore ";
  if (lakh) r += c(lakh) + " Lakh ";
  if (thousand) r += c(thousand) + " Thousand ";
  if (rem) r += c(rem);
  return r.trim();
};

const formatDate = (d) => {
  if (!d) return "-";
  const date = new Date(d);
  return `${String(date.getDate()).padStart(2, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${date.getFullYear()}`;
};

const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const buildReceiptHTML = (receipt) => {
  const amountpaid = parseFloat(receipt.amountpaid) || 0;
  const bookingamount = parseFloat(receipt.bookingamount) || 0;
  const paymentLabel = receipt.paymenttype || "Amount Paid";
  const isCash = (receipt.paymentmode || "").toLowerCase() === "cash";

  // Receipts made after the "layout" snapshot was added are rebuilt with
  // exactly the rows they were printed with (each item, mode, bank, ID).
  // The date, name, seniority no., project and dimension always come from
  // the receipt record, so edits show up.
  const L =
    receipt.layout && Array.isArray(receipt.layout.rows) && receipt.layout.rows.length
      ? receipt.layout
      : null;
  const total = L ? Number(L.total) || amountpaid : amountpaid;
  const amountInWords = numberToWords(Math.floor(total));
  const dimension = receipt.sitedimension && receipt.sitedimension !== "N/A" ? receipt.sitedimension : "";

  const particulars = [];
  if (L) {
    (L.particulars || []).forEach((p) => particulars.push(p));
  } else {
    if (bookingamount > 0)
      particulars.push({ name: "Booking Advance", amount: bookingamount });
    if (amountpaid > 0)
      particulars.push({ name: paymentLabel, amount: amountpaid });
  }
  const pPad = L ? "4px 8px" : "8px";

  const partRows = particulars
    .map(
      (item, idx) => `
    <tr>
      <td style="border:1px solid #000;padding:${pPad};width:5%;text-align:center;">${idx + 1}.</td>
      <td style="border:1px solid #000;padding:${pPad};text-align:left;">${esc(item.name)}</td>
      <td style="border:1px solid #000;padding:${pPad};"></td>
      <td style="border:1px solid #000;padding:${pPad};text-align:center;">${
        item.amount != null && Number(item.amount) > 0
          ? `Rs.${Number(item.amount).toLocaleString("en-IN")}`
          : "-"
      }</td>
      <td style="border:1px solid #000;padding:${pPad};"></td>
    </tr>`,
    )
    .join("");

  const cell = (v, align = "center") =>
    `<td style="border:1px solid #000;padding:6px;text-align:${align};font-size:10px;">${v}</td>`;
  const headers = L
    ? ["S.No", "Dimension", "Payment Type", "Payment Mode", "Bank", "Branch", "Cheque/Transaction ID", "Amount"]
    : ["S.No", "Payment Type", "Payment Mode", "Bank", "Branch", "Cheque/Transaction ID", "Amount"];
  const paymentRows = L
    ? L.rows
        .map(
          (r, i) => `<tr>${cell(i + 1)}${cell(esc(dimension))}${cell(esc(r.name))}${cell(esc(r.paymentMode))}${cell(esc(r.bank))}${cell(esc(r.branch))}${cell(esc(r.transactionId))}${cell(
            `Rs.${Number(r.amount || 0).toLocaleString("en-IN")}`,
            "right",
          )}</tr>`,
        )
        .join("")
    : `<tr>${cell(1)}${cell(esc(paymentLabel))}${cell(esc(receipt.paymentmode || "-"))}${cell(isCash ? "" : esc(receipt.bank || "-"))}${cell("")}${cell(
        isCash ? "" : esc(receipt.transactionid || "-"),
      )}${cell(`Rs.${amountpaid.toLocaleString("en-IN")}`, "right")}</tr>`;

  return `
    <div style="border:2px solid #000;background:#fff;padding:20px;font-family:Arial,sans-serif;width:794px;min-height:1123px;box-sizing:border-box;">
      <div style="display:flex;align-items:center;border-bottom:2px solid #000;padding-bottom:16px;margin-bottom:8px;margin-left:-20px;margin-right:-20px;padding-left:15px;padding-right:15px;gap:12px;">
        <div style="flex-shrink:0;">
          <img src="/images/logo.svg" alt="Logo" style="width:170px;height:170px;object-fit:contain;" crossorigin="anonymous"/>
        </div>
        <div style="flex:1;text-align:center;">
          <div style="font-size:14px;font-weight:bold;margin-bottom:4px;">ನವನಗರ ಹೌಸ್ ಬಿಲ್ಡಿಂಗ್ ಕೋ-ಆಪರೇಟಿವ್ ಸೊಸೈಟಿ ಲಿ.</div>
          <div style="font-size:14px;font-weight:bold;margin-bottom:4px;">NAVANAGARA HOUSE BUILDING CO-OPERATIVE SOCIETY LTD.</div>
          <div style="font-size:11px;margin-bottom:2px;">No.1123, 'A' Block, 20th Cross, Sahakara Nagar, Bangalore - 560092</div>
          <div style="font-size:11px;margin-bottom:2px;">Reg. No: JRB/RGN/CR-04/51588/2024-2025</div>
          <div style="font-size:11px;">www.navanagarahousebuildingsociety.in / Email-navanagarahousingsociety@gmail.com</div>
        </div>
        <div style="width:80px;flex-shrink:0;"></div>
      </div>
      <div style="text-align:center;margin-bottom:8px;">
        <span style="border:2px solid #000;font-weight:bold;font-size:14px;padding:2px 8px;">RECEIPT</span>
      </div>
      <div style="display:flex;justify-content:space-between;margin-bottom:16px;font-size:13px;font-weight:bold;">
        <div>RECEIPT No. ${receipt.receipt_no || "-"}</div>
        <div>Date: ${formatDate(receipt.date)}</div>
      </div>
      <div style="font-size:13px;margin-bottom:16px;">
        <div style="margin-bottom:4px;"><strong>Received From Smt./Shree: ${esc(receipt.name || "-")}</strong></div>
        ${L && L.address ? `<div style="margin-bottom:4px;"><strong>Address: ${esc(L.address)}</strong></div>` : ""}
        <div style="margin-bottom:4px;"><strong>Rupees: ${amountInWords} Only.</strong></div>
        <div><strong>Seniority Number: ${esc(receipt.projectname || "")} (${esc(receipt.seniority_no || "-")})</strong></div>
      </div>
      <div style="margin-bottom:16px;">
        <table style="width:100%;border-collapse:collapse;border:1px solid #000;font-size:11px;">
          <thead><tr>
            ${headers
              .map(
                (h) =>
                  `<th style="border:1px solid #000;padding:6px;text-align:center;font-weight:bold;font-size:10px;">${h}</th>`,
              )
              .join("")}
          </tr></thead>
          <tbody>${paymentRows}</tbody>
        </table>
      </div>
      <div style="margin-bottom:16px;">
        <table style="width:100%;border-collapse:collapse;border:1px solid #000;font-size:12px;">
          <thead><tr>
            <th colspan="2" style="border:1px solid #000;padding:8px;text-align:center;font-weight:bold;width:70%;">Particulars</th>
            <th style="border:1px solid #000;padding:8px;text-align:center;font-weight:bold;width:5%;">L.F</th>
            <th style="border:1px solid #000;padding:8px;text-align:center;font-weight:bold;width:25%;">Rs.</th>
            <th style="border:1px solid #000;padding:8px;text-align:center;font-weight:bold;width:5%;">P</th>
          </tr></thead>
          <tbody>
            ${partRows}
            <tr style="font-weight:bold;">
              <td colspan="2" style="border:1px solid #000;padding:8px;"><strong>Total</strong></td>
              <td style="border:1px solid #000;padding:8px;"></td>
              <td style="border:1px solid #000;padding:8px;text-align:center;">Rs.${total.toLocaleString("en-IN")}</td>
              <td style="border:1px solid #000;padding:8px;"></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div style="font-size:11px;font-style:italic;margin-bottom:32px;">
        *If 30% of the booking amount is not paid within 20 days from the date of booking, 10% penalty apply.
      </div>
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-top:40px;">
        <div>Party's Signature</div>
        <div>President/Secretary</div>
      </div>
    </div>`;
};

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
  const one = (list) => (list.length <= 1 ? list[0] || "" : list.join(", "));
  const row = (name, amount) => {
    const mode = one(modes) || receipt.paymentmode || "";
    const cash = mode.toLowerCase() === "cash";
    return {
      name,
      paymentMode: mode,
      bank: cash ? "" : one(banks),
      branch: "",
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
  if (!(receipt.layout && Array.isArray(receipt.layout.rows) && receipt.layout.rows.length)) {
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

  const html2canvas = (await import("html2canvas")).default;
  const jsPDF = (await import("jspdf")).default;

  const container = document.createElement("div");
  container.style.cssText =
    "position:fixed;left:-9999px;top:0;width:794px;background:#fff;";
  container.innerHTML = buildReceiptHTML(receipt);
  document.body.appendChild(container);

  await new Promise((resolve) => setTimeout(resolve, 600));

  try {
    const canvas = await html2canvas(container, {
      scale: 1,
      useCORS: true,
      logging: false,
      backgroundColor: "#ffffff",
      width: 794,
    });

    const imgData = canvas.toDataURL("image/jpeg", 0.85);
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });
    const pdfW = 210,
      pdfH = 297;
    const imgH = (canvas.height * pdfW) / canvas.width;
    let fw = pdfW,
      fh = imgH;
    if (imgH > pdfH) {
      fh = pdfH;
      fw = (canvas.width * pdfH) / canvas.height;
    }
    pdf.addImage(imgData, "JPEG", (pdfW - fw) / 2, 0, fw, fh);
    pdf.save(filename);
  } finally {
    document.body.removeChild(container);
  }
};