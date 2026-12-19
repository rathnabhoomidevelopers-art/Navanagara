import { useState, useEffect, useRef } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import axios from "axios";
import { toast } from "react-toastify";
import { Header } from "./Header";
import { ReceiptTemplate, renderReceiptPdf } from "./ReceiptTemplate";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:3001";


const PROJECT_TYPES = [
  { name: "New City", code: "NCG" },
  { name: "New City 1", code: "NCS" },
    { name: "New City North", code: "NCL" },
];

const defaultFormData = {
  societyName: "NAVANAGARA HOUSE BUILDING CO-OPERATIVE SOCIETY LTD.",
  societyNameKannada: "ನವನಗರ ಹೌಸ್ ಬಿಲ್ಡಿಂಗ್ ಕೋ-ಆಪರೇಟಿವ್ ಸೊಸೈಟಿ ಲಿ.",
  societyAddress:
    "No.1123, 'A' Block, 20th Cross, Sahakara Nagar, Bangalore - 560092",
  regNo: "Reg. No: JRB/RGN/CR-04/51588/2024-2025",
  website: "www.navanagarahousebuildingsociety.in",
  email: "Email-navanagarahousingsociety@gmail.com",
  receiptNo: "",
  receiptDate: new Date().toISOString().split("T")[0],
  receivedFrom: "",
  membershipId: "",
  phoneNumber: "",
  Email: "",
  siteDimension: "",
  flatNumber: "",
  projectType: "New City",
  seniorityNumber: "",
  paymentMode: "Cheque",
  bankName: "State Bank Of India",
  branch: "",
  chequeNo: "",
};

// Payment items list
const paymentItemsList = [
  "Share",
  "Membership Fee",
  "Admission Fee",
  "Share Fee",
  "Deposits",
  "Booking Advance",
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

const ReceiptForm = ({ initialData = {}, onReceiptGenerate = null }) => {
  const [showReceipt, setShowReceipt] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [paymentItemsError, setPaymentItemsError] = useState("");
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [memberExists, setMemberExists] = useState(false);
  const [hasExistingReceipt, setHasExistingReceipt] = useState(false);
  const [memberValidationMessage, setMemberValidationMessage] = useState("");
  const [isCheckingMember, setIsCheckingMember] = useState(false);
  const receiptRef = useRef(null);
  const [memberAddresses, setMemberAddresses] = useState([]);

  const [seniorityInput, setSeniorityInput] = useState("");
  // Project code (e.g. NCG) — filled from the project, but can be changed manually
  const [projectCode, setProjectCode] = useState(
    PROJECT_TYPES.find(
      (p) => p.name === (initialData.projectType || defaultFormData.projectType),
    )?.code || "",
  );

  const ADMIN_NAMES = ["Vanita", "Sonakshi", "Anitha"];
  const [createdBy, setCreatedBy] = useState(ADMIN_NAMES[0]);

  // Each Transaction ID says which payment item it is for ("" = all items)
  // and its own payment mode ("" = same as the Payment Mode above)
  const [transactionIds, setTransactionIds] = useState([
    { id: "", item: "", mode: "" },
  ]);

  // Membership fee payment (Share + Membership Fee + Admission Fee + Share Fee).
  // Pre-filled from the member's Add Membership details when available.
  const [membershipTxn, setMembershipTxn] = useState({
    checked: false,
    id: "",
    mode: "", // "" = same as the Payment Mode above
    bank: "",
    branch: "",
    fromMember: false,
  });

  const [selectedBanks, setSelectedBanks] = useState([
    { bank: "State Bank Of India", branch: "" },
  ]);

  const [bookingAdvanceRows, setBookingAdvanceRows] = useState([
    { amount: 0, checked: false },
  ]);

  const paymentModes = [
    "Cheque",
    "Cash",
    "Online Transfer",
    "DD",
    "UPI",
    "NEFT/RTGS",
  ];

  const banks = [
    "State Bank Of India",
    "HDFC Bank",
    "ICICI Bank",
    "Axis Bank",
    "Punjab National Bank",
    "Bank of Baroda",
    "Canara Bank",
    "Union Bank of India",
    "Kotak Mahindra Bank",
    "IndusInd Bank",
  ];

  const [paymentItems, setPaymentItems] = useState(
    paymentItemsList
      .filter((item) => item !== "Booking Advance")
      .map((item) => ({
        name: item,
        checked: false,
        amount: 0,
      })),
  );

  const addTransactionId = () => {
    if (transactionIds.length < 3) {
      setTransactionIds([...transactionIds, { id: "", item: "", mode: "" }]);
    }
  };

  const removeTransactionId = (index) => {
    if (transactionIds.length > 1) {
      setTransactionIds(transactionIds.filter((_, i) => i !== index));
    }
  };

  // field = "id" (the transaction number), "item" (which payment item it is for)
  // or "mode" (its payment mode; "" = same as the Payment Mode above)
  const updateTransactionId = (index, field, value) => {
    const updated = transactionIds.map((t, i) =>
      i === index ? { ...t, [field]: value } : t,
    );
    setTransactionIds(updated);
  };

  const updateMembershipTxn = (field, value) => {
    setMembershipTxn((prev) => ({ ...prev, [field]: value }));
  };

  const addBank = () => {
    if (selectedBanks.length < 3) {
      setSelectedBanks([...selectedBanks, { bank: "", branch: "" }]);
    }
  };

  const removeBank = (index) => {
    if (selectedBanks.length > 1) {
      const updated = selectedBanks.filter((_, i) => i !== index);
      setSelectedBanks(updated);
      formik.setFieldValue("bankName", updated[0]?.bank || "");
      formik.setFieldValue("branch", updated[0]?.branch || "");
    }
  };

  const updateBankField = (index, field, value) => {
    const updated = [...selectedBanks];
    updated[index][field] = value;
    setSelectedBanks(updated);
    formik.setFieldValue("bankName", updated[0]?.bank || "");
    formik.setFieldValue("branch", updated[0]?.branch || "");
  };

  const addBookingAdvanceRow = () => {
    if (bookingAdvanceRows.length < 3) {
      setBookingAdvanceRows([
        ...bookingAdvanceRows,
        { amount: 0, checked: false },
      ]);
    }
  };

  const removeBookingAdvanceRow = (index) => {
    if (bookingAdvanceRows.length > 1) {
      setBookingAdvanceRows(bookingAdvanceRows.filter((_, i) => i !== index));
    }
  };

  const updateBookingAdvanceRow = (index, field, value) => {
    const updated = [...bookingAdvanceRows];
    updated[index] = { ...updated[index], [field]: value };
    setBookingAdvanceRows(updated);
  };

  const checkMemberAndReceipts = async (seniorityNumber) => {
    if (!seniorityNumber || seniorityNumber.length < 3) {
      setMemberExists(false);
      setHasExistingReceipt(false);
      setMemberValidationMessage("");
      setMemberAddresses([]);
      return;
    }

    setIsCheckingMember(true);

    try {
      const membersResponse = await axios.get(`${API_BASE}/members`);
      const members = membersResponse.data.data || [];
      const memberFound = members.find(
        (m) => m.seniority_no === seniorityNumber,
      );

      const sitebookingsResponse = await axios.get(
         `${API_BASE}/sitebookings`,
      );
      const sitebookings = sitebookingsResponse.data || [];
      const siteBookingFound = sitebookings.find(
        (s) => s.seniority_no === seniorityNumber,
      );

      const exists = !!(memberFound && siteBookingFound);
      setMemberExists(exists);

      if (memberFound && !siteBookingFound) {
        setMemberValidationMessage(
          "⚠️ Member found but no Site Booking exists. Please create a Site Booking first.",
        );
        setIsCheckingMember(false);
        return;
      }

      if (exists) {
        const foundMember = memberFound || siteBookingFound;
        if (foundMember && foundMember.name) {
          formik.setFieldValue("receivedFrom", foundMember.name);
        }
        if (foundMember && foundMember.email) {
          formik.setFieldValue("Email", foundMember.email);
        }
        if (foundMember && foundMember.mobile) {
          formik.setFieldValue("phoneNumber", foundMember.mobile);
        }
        if (siteBookingFound && siteBookingFound.sitedimension) {
          formik.setFieldValue("siteDimension", siteBookingFound.sitedimension);
        }

        // Project name saved on the member (the code may have been typed manually)
        const memberProject =
          memberFound?.projectname || siteBookingFound?.projectname;
        if (
          memberProject &&
          PROJECT_TYPES.some((p) => p.name === memberProject)
        ) {
          formik.setFieldValue("projectType", memberProject);
        }

        // Membership fee payment details entered in Add Membership
        const mTxn = memberFound?.membership_transactionid || "";
        setMembershipTxn({
          checked: !!mTxn,
          id: mTxn,
          mode: "",
          bank: memberFound?.membership_bank || "",
          branch: memberFound?.membership_branch || "",
          fromMember: !!(
            mTxn ||
            memberFound?.membership_bank ||
            memberFound?.membership_branch
          ),
        });

        const addresses = [];
        if (memberFound?.permanentaddress)
          addresses.push({
            label: "Permanent Address",
            value: memberFound.permanentaddress,
          });
        if (memberFound?.correspondenceaddress)
          addresses.push({
            label: "Correspondence Address",
            value: memberFound.correspondenceaddress,
          });
        setMemberAddresses(addresses);
        if (addresses.length > 0) {
          formik.setFieldValue("flatNumber", addresses[0].value);
        }

        const receiptsResponse = await axios.get(
           `${API_BASE}/receipts`,
        );
        const receipts = receiptsResponse.data.data || [];
        const existingReceipt = receipts.find(
          (r) => r.seniority_no === seniorityNumber,
        );

        setHasExistingReceipt(!!existingReceipt);

        if (existingReceipt) {
          setMemberValidationMessage(
            "✅ Member found. Previous receipt exists - No membership fee required.",
          );
        } else {
          setMemberValidationMessage(
            "✅ Member found. First receipt - ₹2,500 membership fee will be adjusted from your payment.",
          );
        }
      } else {
        setMembershipTxn({
          checked: false,
          id: "",
          mode: "",
          bank: "",
          branch: "",
          fromMember: false,
        });
        setMemberValidationMessage(
          "❌ Member not found. Please add member first in Members or Site Booking.",
        );
      }
    } catch (error) {
      console.error("Error checking member:", error);
      setMemberValidationMessage(
        "⚠️ Error checking member details. Please check your connection.",
      );
      setMemberExists(false);
    } finally {
      setIsCheckingMember(false);
    }
  };

  // Validation Schema
  const validationSchema = Yup.object().shape({
   receiptNo: Yup.string()
  .required("Receipt number is required")
  .matches(
    /^[0-9]+$/,
    "Only numbers allowed",
  ),
    receiptDate: Yup.date().required("Date is required"),
    receivedFrom: Yup.string()
      .required("Received from name is required")
      .min(2, "Minimum 2 characters required")
      .matches(/^[a-zA-Z\s.]+$/, "Only letters, spaces, and periods allowed"),
    phoneNumber: Yup.string()
      .matches(
        /^(\+?[1-9]\d{0,3}|0)?[6-9]\d{9}$/,
        "Enter a valid contact number",
      )
      .required("Phone number is required"),
    Email: Yup.string()
      .required("Email is required")
      .email("Enter valid email"),
    flatNumber: Yup.string()
      .required("Address is required")
      .min(10, "Please provide complete address (minimum 10 characters)"),
    seniorityNumber: Yup.string().required("Seniority number is required"),
    paymentMode: Yup.string().required("Payment mode is required"),
   bankName: Yup.string().when("paymentMode", {
         is: (val) => val !== "Cash",
         then: (schema) =>
           schema.required("Bank name required for non-cash payments"),
         otherwise: (schema) => schema.notRequired(),
       }),
       branch: Yup.string().when("paymentMode", {
         is: (val) => val !== "Cash",
         then: (schema) =>
           schema.required("Branch name required for non-cash payments"),
         otherwise: (schema) => schema.notRequired(),
       }),
       chequeNo: Yup.string().when("paymentMode", {
         is: (val) => val !== "Cash",
         then: (schema) => schema.required("Transaction ID is required"),
         otherwise: (schema) => schema.notRequired(),
       }),
  });

  // Formik setup
  const formik = useFormik({
    initialValues: { ...defaultFormData, ...initialData },
    validationSchema,
    validateOnChange: true,
    validateOnBlur: true,
    onSubmit: (values) => {
      if (validatePaymentItems()) {
        setShowReceipt(true);
      }
    },
  });

  // Check member and receipts when seniority number changes
  useEffect(() => {
    checkMemberAndReceipts(formik.values.seniorityNumber);
  }, [formik.values.seniorityNumber]);

  // auto-build full seniority number when the code or digits change
  useEffect(() => {
    if (projectCode && seniorityInput) {
      const padded = seniorityInput.padStart(3, "0");
      formik.setFieldValue("seniorityNumber", `${projectCode}-${padded}`);
    } else {
      formik.setFieldValue("seniorityNumber", "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectCode, seniorityInput]);

  // Choosing a project fills its default code; the code can then be edited
  const handleProjectTypeChange = (e) => {
    const projectName = e.target.value;
    formik.setFieldValue("projectType", projectName);
    const selected = PROJECT_TYPES.find((p) => p.name === projectName);
    setProjectCode(selected ? selected.code : "");
  };

  const handleProjectCodeChange = (e) => {
    setProjectCode(
      e.target.value
        .toUpperCase()
        .replace(/[^A-Z]/g, "")
        .slice(0, 5),
    );
  };

  const handleSeniorityInputChange = (e) => {
    setSeniorityInput(e.target.value.replace(/\D/g, "").slice(0, 4));
  };

  // Keep the validated fields (chequeNo / bankName / branch) in sync with the
  // transaction + bank rows and the membership payment block
  useEffect(() => {
    const firstTxn =
      transactionIds.find((t) => t.id && t.id.trim())?.id.trim() ||
      (membershipTxn.checked ? membershipTxn.id.trim() : "");
    const useMembershipBank =
      !selectedBanks[0]?.bank && membershipTxn.checked && membershipTxn.bank;
    formik.setFieldValue("chequeNo", firstTxn || "");
    formik.setFieldValue(
      "bankName",
      useMembershipBank ? membershipTxn.bank : selectedBanks[0]?.bank || "",
    );
    formik.setFieldValue(
      "branch",
      useMembershipBank
        ? membershipTxn.branch
        : selectedBanks[0]?.branch || "",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactionIds, membershipTxn, selectedBanks]);

  // Validate payment items
  const validatePaymentItems = () => {
    const checkedItems = paymentItems.filter(
      (item) => item.checked && parseFloat(item.amount || 0) > 0,
    );
    const bookingAdvanceTotal = bookingAdvanceRows.reduce(
      (sum, row) => sum + (row.checked ? parseFloat(row.amount) || 0 : 0),
      0,
    );

    if (checkedItems.length === 0 && bookingAdvanceTotal === 0) {
      setPaymentItemsError(
        "Select at least one payment item with valid amount",
      );
      return false;
    }

    const total = calculateTotal();
    if (total === 0) {
      setPaymentItemsError("Total amount cannot be zero");
      return false;
    }

    setPaymentItemsError("");
    return true;
  };

  // Handle payment item changes
  const handlePaymentItemChange = (index, field, value) => {
    setPaymentItems((prev) => {
      const updated = [...prev];
      const itemName = updated[index].name;

      if (field === "checked") {
        if (MEMBERSHIP_BREAKDOWN[itemName] !== undefined) {
          updated[index] = {
            ...updated[index],
            checked: value,
            amount: value ? MEMBERSHIP_BREAKDOWN[itemName] : 0,
          };
        } else {
          updated[index] = { ...updated[index], [field]: value };
        }
      } else if (field === "amount") {
        if (MEMBERSHIP_BREAKDOWN[itemName] === undefined) {
          const numValue = parseFloat(value);
          if (
            value === "" ||
            (!isNaN(numValue) && numValue >= 0 && numValue <= 100000000)
          ) {
            updated[index] = { ...updated[index], [field]: value };
          }
        }
      }

      return updated;
    });

    if (field === "checked" && value === true) {
      setPaymentItemsError("");
    }
  };

  // Convert number to words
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

    if (num === 0) return "Zero";

    const convertLessThanThousand = (n) => {
      if (n === 0) return "";
      if (n < 10) return ones[n];
      if (n < 20) return teens[n - 10];
      if (n < 100)
        return (
          tens[Math.floor(n / 10)] + (n % 10 !== 0 ? " " + ones[n % 10] : "")
        );
      return (
        ones[Math.floor(n / 100)] +
        " Hundred" +
        (n % 100 !== 0 ? " " + convertLessThanThousand(n % 100) : "")
      );
    };

    if (num < 1000) return convertLessThanThousand(num);

    const crore = Math.floor(num / 10000000);
    const lakh = Math.floor((num % 10000000) / 100000);
    const thousand = Math.floor((num % 100000) / 1000);
    const remainder = num % 1000;

    let result = "";
    if (crore > 0) result += convertLessThanThousand(crore) + " Crore ";
    if (lakh > 0) result += convertLessThanThousand(lakh) + " Lakh ";
    if (thousand > 0)
      result += convertLessThanThousand(thousand) + " Thousand ";
    if (remainder > 0) result += convertLessThanThousand(remainder);

    return result.trim();
  };

  // Calculate total — always uses raw entered amounts
  const calculateTotal = () => {
    const itemsTotal = paymentItems.reduce((sum, item) => {
      return sum + (item.checked ? parseFloat(item.amount || 0) : 0);
    }, 0);
    const bookingAdvanceTotal = bookingAdvanceRows.reduce(
      (sum, row) => sum + (row.checked ? parseFloat(row.amount) || 0 : 0),
      0,
    );
    return itemsTotal + bookingAdvanceTotal;
  };

  // Format date
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    return `${day}-${month}-${year}`;
  };

  // Download PDF
  const handleDownloadPDF = async () => {
    if (!memberExists) {
      toast.error(
        "❌ Member not found! Please add the member in Members or Site Booking first.",
      );
      return;
    }

    const errors = await formik.validateForm();
    formik.setTouched({
      receiptNo: true,
      receiptDate: true,
      receivedFrom: true,
      phoneNumber: true,
      Email: true,
      flatNumber: true,
      seniorityNumber: true,
      bankName: true,
      branch: true,
      chequeNo: true,
    });

    const paymentItemsOk = validatePaymentItems();
    if (Object.keys(errors).length === 0 && paymentItemsOk) {
      try {
        setIsGeneratingPDF(true);

        // Same template + same PDF steps as the receipt download uses
        const pdf = await renderReceiptPdf(templateData());

        const projectPart = (formik.values.projectType || "").replace(
          /[^a-zA-Z0-9]/g,
          "_",
        );
        const seniorityPart = (formik.values.seniorityNumber || "").replace(
          /[^a-zA-Z0-9]/g,
          "_",
        );
        const receiptPart = (formik.values.receiptNo || "draft").replace(
          /[^a-zA-Z0-9]/g,
          "_",
        );
        const filename = `${projectPart}_${seniorityPart}.pdf`;
        const pdfBase64 = pdf.output("datauristring").split(",")[1];

        // Download the PDF immediately — never wait for the server (email/cloud can be slow)
        pdf.save(filename);
        toast.info("📄 Receipt PDF downloaded. Saving & emailing...");

        // Same rows as printed on the receipt (membership items = "Membership Fee")
        const receiptRows = getReceiptRows();
        const paymentTypeStr = receiptRows.map((r) => r.name).join(", ");
        const transactionIdStr = [
          ...new Set(
            receiptRows
              .filter((r) => r.transactionId)
              .map((r) => `${r.transactionId} (${r.name})`),
          ),
        ].join(", ");
        const bankStr = [
          ...new Set(receiptRows.map((r) => r.bank).filter(Boolean)),
        ].join(", ");
        const branchStr = [
          ...new Set(receiptRows.map((r) => r.branch).filter(Boolean)),
        ].join(", ");

        try {
          const receiptPayload = {
            receiptNo: formik.values.receiptNo,
            membershipid: formik.values.seniorityNumber,
            name: formik.values.receivedFrom,
            projectname: formik.values.projectType,
            date: formik.values.receiptDate,
            amountpaid: adjustedTotal,
            mobilenumber: formik.values.phoneNumber,
            email: formik.values.Email,
            // every mode used on this receipt, e.g. "UPI, Cheque"
            paymentmode:
              [...new Set(receiptRows.map((r) => r.paymentMode))].join(", ") ||
              formik.values.paymentMode,
            paymenttype: paymentTypeStr,
            transactionid: transactionIdStr,
            dimension: formik.values.siteDimension || "N/A",
            bank: bankStr,
            branch: branchStr,
            created_by: createdBy,
            pdfBase64,
            pdfFilename: filename,
            // What the receipt prints, so it can be rebuilt in the same
            // template if the receipt is edited later (new date, name, etc.)
            layout: (() => {
              const td = templateData();
              return {
                address: td.address || "",
                rows: td.rows,
                particulars: td.particulars,
                total: Number(td.total) || 0,
              };
            })(),
          };

          const response = await axios.post(
            `${API_BASE}/receipt`,
            receiptPayload,
            { timeout: 90000 },
          );
          if (response.data && response.data.success) {
            toast.success(
              "✅ Receipt generated, downloaded and emailed successfully!",
            );
          } else {
            toast.warning(
              `Receipt downloaded, but server said: ${response.data?.message || "not saved"}`,
            );
          }
        } catch (backendError) {
          console.error("⚠️ Backend error:", backendError);
          const serverMsg =
            backendError?.response?.data?.message || backendError.message;
          toast.warning(
            `Receipt downloaded, but saving/email failed: ${serverMsg}`,
            { autoClose: 9000 },
          );
        }

        setIsGeneratingPDF(false);
      } catch (error) {
        console.error("Error generating receipt:", error);
        toast.error(`Failed to generate receipt: ${error.message}`);
        setIsGeneratingPDF(false);
      }
    } else {
      // Tell the user exactly what is blocking the PDF (previously it failed silently)
      const problems = Object.values(errors).filter(Boolean);
      if (!paymentItemsOk) {
        problems.push("Select at least one payment item with an amount");
      }
      toast.error(
        `❌ Cannot generate receipt. Please fix: ${problems.slice(0, 4).join(" • ")}${
          problems.length > 4 ? ` (+${problems.length - 4} more)` : ""
        }`,
        { autoClose: 8000 },
      );
      const firstKey = Object.keys(errors)[0];
      if (firstKey) {
        const el = document.querySelector(`[name="${firstKey}"]`);
        if (el && el.scrollIntoView) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
      setIsGeneratingPDF(false);
    }
  };

  const total = calculateTotal();

  const shouldApplyMembershipFeeAdjustment = () => {
    if (!memberExists || hasExistingReceipt) return false;
    const userSelectedMembershipItems = paymentItems.some(
      (item) => item.checked && MEMBERSHIP_BREAKDOWN[item.name] !== undefined,
    );
    return !userSelectedMembershipItems;
  };

  const getAdjustedBreakdownData = () => {
    const adjustedItems = paymentItems.map((item) => ({ ...item }));
    const adjustedAdvance = bookingAdvanceRows.map((row) => ({ ...row }));

    if (!shouldApplyMembershipFeeAdjustment()) {
      return { adjustedItems, adjustedAdvance };
    }

    let remaining = TOTAL_MEMBERSHIP_FEE;

    for (let i = 0; i < adjustedItems.length; i++) {
      const item = adjustedItems[i];
      if (
        item.checked &&
        !MEMBERSHIP_BREAKDOWN[item.name] &&
        parseFloat(item.amount) > 0 &&
        remaining > 0
      ) {
        const amt = parseFloat(item.amount);
        if (amt >= remaining) {
          adjustedItems[i].amount = amt - remaining;
          remaining = 0;
          break;
        } else {
          adjustedItems[i].amount = 0;
          remaining -= amt;
        }
      }
    }

    if (remaining > 0) {
      for (let i = 0; i < adjustedAdvance.length; i++) {
        if (
          adjustedAdvance[i].checked &&
          parseFloat(adjustedAdvance[i].amount) > 0 &&
          remaining > 0
        ) {
          const amt = parseFloat(adjustedAdvance[i].amount);
          if (amt >= remaining) {
            adjustedAdvance[i].amount = amt - remaining;
            remaining = 0;
            break;
          } else {
            adjustedAdvance[i].amount = 0;
            remaining -= amt;
          }
        }
      }
    }

    if (remaining === 0) {
      Object.keys(MEMBERSHIP_BREAKDOWN).forEach((itemName) => {
        const index = adjustedItems.findIndex((i) => i.name === itemName);
        if (index !== -1) {
          adjustedItems[index] = {
            ...adjustedItems[index],
            checked: true,
            amount: MEMBERSHIP_BREAKDOWN[itemName],
          };
        }
      });
    }

    return { adjustedItems, adjustedAdvance };
  };

  const { adjustedItems, adjustedAdvance } = getAdjustedBreakdownData();

  const getAdjustedTotal = () => {
    const itemsTotal = adjustedItems.reduce((sum, item) => {
      return sum + (item.checked ? parseFloat(item.amount || 0) : 0);
    }, 0);
    const advanceTotal = adjustedAdvance.reduce((sum, row) => {
      return sum + (row.checked ? parseFloat(row.amount || 0) : 0);
    }, 0);
    return itemsTotal + advanceTotal;
  };

  const adjustedTotal = getAdjustedTotal();
  const amountInWords = numberToWords(adjustedTotal);

  // Rows of the top table (S.No / Dimension / Payment Type / ... / Amount).
  // Share + Membership Fee + Admission Fee + Share Fee are shown together as
  // ONE "Membership Fee" row (the Particulars table still lists them one by one).
  const MEMBERSHIP_ROW_NAME = "Membership Fee";

  const getAllCheckedItems = () => {
    const membershipAmount = adjustedItems.reduce(
      (sum, item) =>
        MEMBERSHIP_BREAKDOWN[item.name] !== undefined &&
        item.checked &&
        parseFloat(item.amount) > 0
          ? sum + parseFloat(item.amount)
          : sum,
      0,
    );
    const membershipRow =
      membershipAmount > 0
        ? [
            {
              name: MEMBERSHIP_ROW_NAME,
              amount: membershipAmount,
              checked: true,
              isMembership: true,
            },
          ]
        : [];

    const items = adjustedItems.filter(
      (item) =>
        item.checked &&
        parseFloat(item.amount) > 0 &&
        MEMBERSHIP_BREAKDOWN[item.name] === undefined,
    );

    const checkedAdvanceCount = bookingAdvanceRows.filter(
      (row) => row.checked && parseFloat(row.amount) > 0,
    ).length;
    let advanceNo = 0;
    const advanceItems = [];
    bookingAdvanceRows.forEach((row, originalIndex) => {
      if (!(row.checked && parseFloat(row.amount) > 0)) return;
      advanceNo += 1;
      advanceItems.push({
        name:
          checkedAdvanceCount > 1
            ? `Booking Advance ${advanceNo}`
            : "Booking Advance",
        amount: adjustedAdvance[originalIndex]?.amount ?? row.amount,
        checked: true,
      });
    });

    return [...membershipRow, ...items, ...advanceItems];
  };

  const isMembershipIncluded = () =>
    getAllCheckedItems().some((row) => row.isMembership);

  // Payment mode of a transaction row ("" = same as the Payment Mode above)
  const modeOf = (t) => t.mode || formik.values.paymentMode;

  // Transaction ID + payment mode shown on a row of the receipt
  const getRowPayment = (row, otherRowIndex) => {
    if (row.isMembership && membershipTxn.checked && membershipTxn.id.trim()) {
      return { id: membershipTxn.id.trim(), mode: modeOf(membershipTxn) };
    }
    // A row counts if it has an ID, or is marked Cash (cash needs no ID)
    const filled = transactionIds.filter(
      (t) => (t.id && t.id.trim()) || modeOf(t) === "Cash",
    );
    const join = (list) => ({
      id: list
        .map((t) => (t.id || "").trim())
        .filter(Boolean)
        .join(", "),
      mode: [...new Set(list.map(modeOf))].join(", "),
    });
    const forThisItem = filled.filter((t) => t.item === row.name);
    if (forThisItem.length) return join(forThisItem);
    const forAll = filled.filter((t) => !t.item);
    if (!forAll.length) return { id: "", mode: formik.values.paymentMode };
    if (row.isMembership) return join([forAll[0]]);
    return join([forAll[otherRowIndex] || forAll[0]]);
  };

  // Bank + branch shown on a row of the receipt
  const getRowBank = (row, otherRowIndex) => {
    if (row.isMembership && membershipTxn.checked && membershipTxn.bank) {
      return { bank: membershipTxn.bank, branch: membershipTxn.branch };
    }
    const entry = row.isMembership
      ? selectedBanks[0]
      : selectedBanks[otherRowIndex] || selectedBanks[0];
    return { bank: entry?.bank || "", branch: entry?.branch || "" };
  };

  // Each row with its payment mode / transaction id / bank / branch worked out
  const getReceiptRows = () => {
    let otherIndex = 0;
    return getAllCheckedItems().map((row) => {
      const idx = row.isMembership ? 0 : otherIndex++;
      const isMembershipWithOwnPayment =
        row.isMembership && membershipTxn.checked && membershipTxn.id.trim();
      // Payment Mode "Cash" above = the whole receipt is cash
      // (except a membership fee that has its own transaction)
      const pay =
        formik.values.paymentMode === "Cash" && !isMembershipWithOwnPayment
          ? { id: "", mode: "Cash" }
          : getRowPayment(row, idx);
      const isCash = pay.mode === "Cash";
      const { bank, branch } = getRowBank(row, idx);
      return {
        ...row,
        paymentMode: pay.mode,
        transactionId: isCash ? "" : pay.id,
        bank: isCash ? "" : bank,
        branch: isCash ? "" : branch,
      };
    });
  };

  // Everything the printed receipt shows (also saved with the receipt so the
  // download can rebuild it in the same template after an edit)
  const templateData = () => ({
    receiptNo: formik.values.receiptNo,
    date: formatDate(formik.values.receiptDate),
    receivedFrom: formik.values.receivedFrom,
    address: formik.values.flatNumber,
    amountInWords,
    projectType: formik.values.projectType,
    seniorityNumber: formik.values.seniorityNumber,
    siteDimension: formik.values.siteDimension,
    rows: getReceiptRows().map((r) => ({
      name: r.name,
      paymentMode: r.paymentMode,
      bank: r.bank,
      branch: r.branch,
      transactionId: r.transactionId,
      amount: r.amount,
    })),
    particulars: [
      ...adjustedItems.map((item) => ({
        name: item.name,
        amount:
          item.checked && parseFloat(item.amount) > 0 ? item.amount : null,
      })),
      ...bookingAdvanceRows.map((row, index) => {
        const hasAmount = row.checked && parseFloat(row.amount) > 0;
        const shown = hasAmount
          ? (adjustedAdvance[index]?.amount ?? row.amount)
          : null;
        return {
          name:
            bookingAdvanceRows.length > 1
              ? `Booking Advance ${index + 1}`
              : "Booking Advance",
          amount: shown !== null && parseFloat(shown) > 0 ? shown : null,
        };
      }),
    ],
    total: adjustedTotal,
  });

  const ReceiptContent = () => <ReceiptTemplate data={templateData()} />;

  return (
    <div className="min-h-screen bg-white">
      <style>{`
 @media print {
  body { background: white !important; margin: 0 !important; padding: 0 !important; }
  html, body { height: 100%; overflow: visible; }
  .no-print { display: none !important; }
  .print-container { display: block !important; position: relative !important; left: 0 !important; visibility: visible !important; }
 .a4-receipt { 
  box-shadow: none !important; 
  margin: 0 !important; 
  width: 210mm !important; 
  min-height: 297mm !important; 
  padding: 6px 6px!important;
  page-break-after: avoid !important; 
  display: block !important; 
  visibility: visible !important; 
}
  @page { size: A4 portrait; margin: 0; }
}

body { background: white !important; }
.a4-receipt { 
  width: 206mm; 
  min-height: 297mm; 
  padding: 6px 6px;
  background: white; 
  margin: 2mm auto; 
  box-sizing: border-box; 
}
.receipt-panel { font-family: Arial, sans-serif; }
`}</style>

      <div>
        <Header />
      </div>

      <div className="max-w-4xl px-[50px] p-6">
        <h2 className="text-[24px] font-semibold text-gray-800 mb-4 mt-2">
          Receipt Form
        </h2>
        <form onSubmit={formik.handleSubmit}>
          {/* Suggestions for the Bank text boxes (any bank name can be typed) */}
          <datalist id="receipt-bank-suggestions">
            {banks.map((bank) => (
              <option key={bank} value={bank} />
            ))}
          </datalist>
          <div className="no-print bg-[#FAF9FF] rounded-lg shadow-sm p-5">
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Receipt Number */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Receipt Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="receiptNo"
                    value={formik.values.receiptNo}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    placeholder="e.g., RCP/2024/001"
                    className={`w-full px-3 py-1.5 text-sm border rounded-md focus:outline-none focus:ring-1 ${
                      formik.touched.receiptNo && formik.errors.receiptNo
                        ? "border-red-500 focus:ring-red-500"
                        : "border-gray-300 focus:ring-purple-500"
                    }`}
                  />
                  {formik.touched.receiptNo && formik.errors.receiptNo && (
                    <p className="text-red-500 text-xs mt-0.5">
                      {formik.errors.receiptNo}
                    </p>
                  )}
                </div>

                {/* Project Name */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Project Name <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="projectType"
                    value={formik.values.projectType}
                    onChange={handleProjectTypeChange}
                    onBlur={formik.handleBlur}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-500"
                  >
                    {PROJECT_TYPES.map((project) => (
                      <option key={project.name} value={project.name}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Seniority Number */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Seniority Number <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={projectCode}
                      onChange={handleProjectCodeChange}
                      placeholder="Code"
                      maxLength={5}
                      title="Project code — filled from the project, you can change it (e.g. NCG, NCL, NCS)"
                      className="w-20 px-2 py-1.5 text-sm font-semibold bg-purple-50 text-purple-700 border border-purple-300 rounded-md uppercase focus:outline-none focus:ring-1 focus:ring-purple-500"
                    />
                    <span className="text-gray-500 font-semibold">-</span>
                    <input
                      type="text"
                      value={seniorityInput}
                      onChange={handleSeniorityInputChange}
                      placeholder="001"
                      maxLength={4}
                      className={`w-full px-3 py-1.5 text-sm border rounded-md focus:outline-none focus:ring-1 ${
                        formik.touched.seniorityNumber &&
                        formik.errors.seniorityNumber
                          ? "border-red-500 focus:ring-red-500"
                          : "border-gray-300 focus:ring-purple-500"
                      }`}
                    />
                  </div>
                  {formik.values.seniorityNumber && (
                    <p className="text-xs text-blue-600 font-semibold mt-1">
                      Generated: {formik.values.seniorityNumber}
                    </p>
                  )}
                  {isCheckingMember && (
                    <div className="mt-1 p-2 bg-blue-50 border border-blue-200 rounded-md">
                      <p className="text-xs text-blue-800">
                        🔍 Checking member...
                      </p>
                    </div>
                  )}
                  {memberValidationMessage && !isCheckingMember && (
                    <div
                      className={`mt-1 p-2 border rounded-md ${
                        memberExists
                          ? hasExistingReceipt
                            ? "bg-green-50 border-green-200"
                            : "bg-yellow-50 border-yellow-200"
                          : "bg-red-50 border-red-200"
                      }`}
                    >
                      <p
                        className={`text-xs font-semibold ${
                          memberExists
                            ? hasExistingReceipt
                              ? "text-green-800"
                              : "text-yellow-800"
                            : "text-red-800"
                        }`}
                      >
                        {memberValidationMessage}
                      </p>
                    </div>
                  )}
                  {formik.touched.seniorityNumber &&
                    formik.errors.seniorityNumber && (
                      <p className="text-red-500 text-xs mt-0.5">
                        {formik.errors.seniorityNumber}
                      </p>
                    )}
                </div>

                {/* Name */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="receivedFrom"
                    value={formik.values.receivedFrom}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    placeholder="Auto-filled from database"
                    className={`w-full px-3 py-1.5 text-sm border rounded-md focus:outline-none focus:ring-1 ${
                      formik.touched.receivedFrom && formik.errors.receivedFrom
                        ? "border-red-500 focus:ring-red-500"
                        : "border-gray-300 focus:ring-purple-500"
                    }`}
                  />
                  {formik.touched.receivedFrom &&
                    formik.errors.receivedFrom && (
                      <p className="text-red-500 text-xs mt-0.5">
                        {formik.errors.receivedFrom}
                      </p>
                    )}
                </div>

                {/* Payment Mode */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Payment Mode <span className="text-red-500">*</span>
                    <span className="text-gray-400 ml-1">
                      (default — each Transaction ID can have its own)
                    </span>
                  </label>
                  <select
                    name="paymentMode"
                    value={formik.values.paymentMode}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-500"
                  >
                    {paymentModes.map((mode) => (
                      <option key={mode} value={mode}>
                        {mode}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Membership fee payment — shown when the receipt includes the
                    membership fee (Share / Membership Fee / Admission Fee / Share Fee) */}
                {isMembershipIncluded() && (
                  <div className="md:col-span-2 border border-purple-200 bg-purple-50 rounded-md p-3">
                    <label className="flex items-center gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={membershipTxn.checked}
                        onChange={(e) =>
                          updateMembershipTxn("checked", e.target.checked)
                        }
                        className="w-3.5 h-3.5 cursor-pointer"
                      />
                      Membership — separate Transaction ID for the Membership
                      Fee
                      {membershipTxn.fromMember && (
                        <span className="font-normal text-purple-600">
                          (filled from Add Membership)
                        </span>
                      )}
                    </label>
                    {membershipTxn.checked && (
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mt-2">
                        <select
                          value={membershipTxn.mode || formik.values.paymentMode}
                          onChange={(e) =>
                            updateMembershipTxn(
                              "mode",
                              e.target.value === formik.values.paymentMode
                                ? ""
                                : e.target.value,
                            )
                          }
                          title="Payment mode of the membership fee"
                          className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                        >
                          {paymentModes.map((mode) => (
                            <option key={mode} value={mode}>
                              Mode: {mode}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={membershipTxn.id}
                          onChange={(e) =>
                            updateMembershipTxn("id", e.target.value)
                          }
                          placeholder="Membership Transaction ID"
                          className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                        />
                        <input
                          type="text"
                          list="receipt-bank-suggestions"
                          value={membershipTxn.bank}
                          onChange={(e) =>
                            updateMembershipTxn("bank", e.target.value)
                          }
                          placeholder="Bank (blank = same as below)"
                          autoComplete="off"
                          className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                        />
                        <input
                          type="text"
                          value={membershipTxn.branch}
                          onChange={(e) =>
                            updateMembershipTxn("branch", e.target.value)
                          }
                          placeholder="Branch"
                          className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md bg-white focus:outline-none focus:ring-1 focus:ring-purple-500"
                        />
                      </div>
                    )}
                    <p className="text-xs text-gray-500 mt-1">
                      Shown on the "Membership Fee" row of the receipt.
                    </p>
                  </div>
                )}

                {/* Transaction IDs — each one says which payment item it is for */}
                {formik.values.paymentMode !== "Cash" && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Transaction ID <span className="text-red-500">*</span>
                      <span className="text-gray-400 ml-1">(max 3)</span>
                    </label>
                    {transactionIds.map((tid, index) => {
                      const rowNames = getAllCheckedItems().map((r) => r.name);
                      const itemMissing =
                        tid.item && !rowNames.includes(tid.item);
                      return (
                        <div key={index} className="mb-2">
                          <div className="flex gap-2">
                            <select
                              value={modeOf(tid)}
                              onChange={(e) =>
                                updateTransactionId(
                                  index,
                                  "mode",
                                  e.target.value === formik.values.paymentMode
                                    ? ""
                                    : e.target.value,
                                )
                              }
                              title="Payment mode of this transaction"
                              className="w-44 px-2 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-500"
                            >
                              {paymentModes.map((mode) => (
                                <option key={mode} value={mode}>
                                  Mode: {mode}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={tid.id}
                              onChange={(e) =>
                                updateTransactionId(index, "id", e.target.value)
                              }
                              placeholder={
                                modeOf(tid) === "Cash"
                                  ? "Cash — no ID needed"
                                  : `Transaction ID ${index + 1}`
                              }
                              className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-500"
                            />
                            <select
                              value={tid.item}
                              onChange={(e) =>
                                updateTransactionId(
                                  index,
                                  "item",
                                  e.target.value,
                                )
                              }
                              title="Which payment item is this transaction for?"
                              className="w-56 px-2 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-500"
                            >
                              <option value="">For: All payment items</option>
                              {rowNames.map((name) => (
                                <option key={name} value={name}>
                                  For: {name}
                                </option>
                              ))}
                              {itemMissing && (
                                <option value={tid.item}>
                                  For: {tid.item} (not selected)
                                </option>
                              )}
                            </select>
                            {transactionIds.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeTransactionId(index)}
                                className="px-3 py-1.5 text-sm bg-red-100 text-red-600 rounded-md hover:bg-red-200"
                              >
                                ✕
                              </button>
                            )}
                          </div>
                          {itemMissing && (
                            <p className="text-xs text-orange-600 mt-0.5">
                              "{tid.item}" is not selected in Payment Items —
                              this ID will not show on the receipt.
                            </p>
                          )}
                        </div>
                      );
                    })}
                    {transactionIds.length < 3 && (
                      <button
                        type="button"
                        onClick={addTransactionId}
                        className="text-xs text-purple-600 hover:text-purple-800 font-medium"
                      >
                        + Add Transaction ID
                      </button>
                    )}
                    {formik.touched.chequeNo && formik.errors.chequeNo && (
                      <p className="text-red-500 text-xs mt-0.5">
                        {formik.errors.chequeNo}
                      </p>
                    )}
                  </div>
                )}

                {/* Paid Amount */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Paid Amount <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={`₹${total.toLocaleString()}`}
                    readOnly
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md bg-gray-50 focus:outline-none"
                  />
                </div>

                {/* Site Dimension */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Site Dimension
                  </label>
                  <input
                    type="text"
                    name="siteDimension"
                    value={formik.values.siteDimension}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    placeholder="e.g., 30x40"
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Auto-filled from Site Booking if available
                  </p>
                </div>

                {/* Bank & Branch */}
                {formik.values.paymentMode !== "Cash" && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Bank & Branch <span className="text-red-500">*</span>
                      <span className="text-gray-400 ml-1">(max 3)</span>
                    </label>
                    {selectedBanks.map((bankEntry, index) => (
                      <div key={index} className="flex gap-2 mb-2 items-start">
                        <div className="flex-1">
                          <input
                            type="text"
                            list="receipt-bank-suggestions"
                            value={bankEntry.bank}
                            onChange={(e) =>
                              updateBankField(index, "bank", e.target.value)
                            }
                            placeholder="Enter bank name"
                            autoComplete="off"
                            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-500"
                          />
                        </div>
                        <div className="flex-1">
                          <input
                            type="text"
                            value={bankEntry.branch}
                            onChange={(e) =>
                              updateBankField(index, "branch", e.target.value)
                            }
                            placeholder="Enter branch name"
                            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-500"
                          />
                        </div>
                        {selectedBanks.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeBank(index)}
                            className="px-3 py-1.5 text-sm bg-red-100 text-red-600 rounded-md hover:bg-red-200"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    ))}
                    {selectedBanks.length < 3 && (
                      <button
                        type="button"
                        onClick={addBank}
                        className="text-xs text-purple-600 hover:text-purple-800 font-medium"
                      >
                        + Add Bank
                      </button>
                    )}
                  </div>
                )}

                {/* Phone Number */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="phoneNumber"
                    value={formik.values.phoneNumber}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    placeholder="Auto-filled from database"
                    className={`w-full px-3 py-1.5 text-sm border rounded-md focus:outline-none focus:ring-1 ${
                      formik.touched.phoneNumber && formik.errors.phoneNumber
                        ? "border-red-500 focus:ring-red-500"
                        : "border-gray-300 focus:ring-purple-500"
                    }`}
                  />
                  {formik.touched.phoneNumber && formik.errors.phoneNumber && (
                    <p className="text-red-500 text-xs mt-0.5">
                      {formik.errors.phoneNumber}
                    </p>
                  )}
                </div>

                {/* Email */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    name="Email"
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    value={formik.values.Email}
                    placeholder="Auto-filled from database"
                    className={`w-full px-3 py-1.5 text-sm border rounded-md focus:outline-none focus:ring-1 ${
                      formik.touched.Email && formik.errors.Email
                        ? "border-red-500 focus:ring-red-500"
                        : "border-gray-300 focus:ring-purple-500"
                    }`}
                  />
                  {formik.touched.Email && formik.errors.Email && (
                    <div className="text-red-500 text-xs mt-1">
                      {formik.errors.Email}
                    </div>
                  )}
                </div>

                {/* Receipt Date */}
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Receipt Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="receiptDate"
                    value={formik.values.receiptDate}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    max={new Date().toISOString().split("T")[0]}
                    className={`w-full px-3 py-1.5 text-sm border rounded-md focus:outline-none focus:ring-1 ${
                      formik.touched.receiptDate && formik.errors.receiptDate
                        ? "border-red-500 focus:ring-red-500"
                        : "border-gray-300 focus:ring-purple-500"
                    }`}
                  />
                  {formik.touched.receiptDate && formik.errors.receiptDate && (
                    <p className="text-red-500 text-xs mt-0.5">
                      {formik.errors.receiptDate}
                    </p>
                  )}
                </div>

                {/* Address */}
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Address <span className="text-red-500">*</span>
                  </label>
                  {memberAddresses.length > 0 && (
                    <select
                      className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-500 bg-white mb-2"
                      value={formik.values.flatNumber}
                      onChange={(e) =>
                        formik.setFieldValue("flatNumber", e.target.value)
                      }
                    >
                      <option value="" disabled>
                        — Select a saved address —
                      </option>
                      {memberAddresses.map((addr, idx) => (
                        <option key={idx} value={addr.value}>
                          {addr.label}: {addr.value}
                        </option>
                      ))}
                    </select>
                  )}
                  <textarea
                    name="flatNumber"
                    value={formik.values.flatNumber}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    rows="2"
                    placeholder="Complete address with pincode"
                    className={`w-full px-3 py-1.5 text-sm border rounded-md focus:outline-none focus:ring-1 ${
                      formik.touched.flatNumber && formik.errors.flatNumber
                        ? "border-red-500 focus:ring-red-500"
                        : "border-gray-300 focus:ring-purple-500"
                    }`}
                  />
                  {memberAddresses.length > 0 && (
                    <p className="text-xs text-gray-400 mt-0.5">
                      Select from dropdown or type a custom address above
                    </p>
                  )}
                  {formik.touched.flatNumber && formik.errors.flatNumber && (
                    <p className="text-red-500 text-xs mt-0.5">
                      {formik.errors.flatNumber}
                    </p>
                  )}
                </div>
              </div>

              {/* Payment Items */}
              <div>
                <h3 className="text-sm font-semibold text-gray-800 mb-2">
                  Payment Items <span className="text-red-500">*</span>
                </h3>

                {paymentItemsError && (
                  <div className="mb-2 p-2 bg-red-50 border border-red-200 rounded-md">
                    <p className="text-red-600 text-xs font-semibold">
                      {paymentItemsError}
                    </p>
                  </div>
                )}

                <div className="max-h-40 overflow-y-auto border border-gray-200 rounded-md p-2 mb-3">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                    {paymentItems.map((item, index) => {
                      const isMembershipItem =
                        MEMBERSHIP_BREAKDOWN[item.name] !== undefined;
                      return (
                        <div
                          key={index}
                          className="flex items-center gap-2 p-1.5 bg-gray-50 rounded hover:bg-gray-100 transition"
                        >
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={(e) =>
                              handlePaymentItemChange(
                                index,
                                "checked",
                                e.target.checked,
                              )
                            }
                            className="w-3.5 h-3.5 cursor-pointer flex-shrink-0"
                          />
                          <label className="flex-1 text-xs font-medium text-gray-700 min-w-0">
                            {item.name}
                            {isMembershipItem && (
                              <span className="ml-1 text-xs text-blue-600">
                                (₹{MEMBERSHIP_BREAKDOWN[item.name]})
                              </span>
                            )}
                          </label>
                          <input
                            type="number"
                            value={item.amount || ""}
                            onChange={(e) =>
                              handlePaymentItemChange(
                                index,
                                "amount",
                                e.target.value,
                              )
                            }
                            disabled={isMembershipItem}
                            placeholder="₹"
                            min="0"
                            max="100000000"
                            className="w-20 px-2 py-1 text-xs border border-gray-300 rounded focus:border-purple-500 focus:outline-none disabled:bg-gray-100 flex-shrink-0"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Booking Advance rows */}
                <div className="border border-gray-200 rounded-md p-3 bg-gray-50">
                  <div className="flex justify-between items-center mb-2">
                    <h4 className="text-xs font-semibold text-gray-700">
                      Booking Advance
                      <span className="text-gray-400 ml-1">(max 3)</span>
                    </h4>
                    {bookingAdvanceRows.length < 3 && (
                      <button
                        type="button"
                        onClick={addBookingAdvanceRow}
                        className="text-xs text-purple-600 hover:text-purple-800 font-medium"
                      >
                        + Add Row
                      </button>
                    )}
                  </div>

                  {bookingAdvanceRows.map((row, index) => (
                    <div key={index} className="flex gap-2 mb-2 items-center">
                      <input
                        type="checkbox"
                        checked={row.checked}
                        onChange={(e) =>
                          updateBookingAdvanceRow(
                            index,
                            "checked",
                            e.target.checked,
                          )
                        }
                        className="w-3.5 h-3.5 cursor-pointer flex-shrink-0"
                      />
                      <label className="text-xs text-gray-600 w-32 flex-shrink-0">
                        {bookingAdvanceRows.length > 1
                          ? `Booking Advance ${index + 1}`
                          : "Booking Advance"}
                      </label>
                      <input
                        type="number"
                        value={row.amount || ""}
                        onChange={(e) =>
                          updateBookingAdvanceRow(
                            index,
                            "amount",
                            e.target.value,
                          )
                        }
                        disabled={!row.checked}
                        placeholder="₹ Amount"
                        min="0"
                        className="flex-1 px-2 py-1 text-xs border border-gray-300 rounded focus:border-purple-500 focus:outline-none disabled:bg-gray-100"
                      />
                      {bookingAdvanceRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeBookingAdvanceRow(index)}
                          className="px-2 py-1 text-xs bg-red-100 text-red-600 rounded hover:bg-red-200"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Total */}
              <div
                className={`border rounded-md p-3 ${
                  total > 0
                    ? "bg-green-50 border-green-200"
                    : "bg-gray-50 border-gray-200"
                }`}
              >
                <div
                  className={`text-sm font-semibold ${total > 0 ? "text-green-800" : "text-gray-600"}`}
                >
                  Total Amount: ₹{total.toLocaleString("en-IN")}
                </div>
                <div
                  className={`text-xs mt-0.5 ${total > 0 ? "text-green-600" : "text-gray-500"}`}
                >
                  {total > 0
                    ? `${amountInWords} Rupees Only`
                    : "No amount selected"}
                </div>
              </div>

              {/* Created By */}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Created By <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-2">
                  <select
                    value={createdBy}
                    onChange={(e) => setCreatedBy(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-500"
                  >
                    {ADMIN_NAMES.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={createdBy}
                    onChange={(e) => setCreatedBy(e.target.value)}
                    placeholder="Or type name"
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(true)}
                  className="px-8 py-2 border-2 border-purple-500 text-purple-600 text-sm font-semibold rounded-full hover:bg-purple-50 transition-all duration-200"
                >
                  👁 Preview
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPDF}
                  disabled={isGeneratingPDF || !memberExists}
                  className={`px-10 py-2 bg-gradient-to-r from-yellow-400 via-purple-500 to-purple-600 text-white text-sm font-semibold rounded-full shadow-md hover:shadow-lg transform hover:scale-105 transition-all duration-200 ${
                    isGeneratingPDF || !memberExists
                      ? "opacity-50 cursor-not-allowed"
                      : ""
                  }`}
                >
                  {isGeneratingPDF ? "Generating..." : "GENERATE RECEIPT"}
                </button>
              </div>
            </div>
          </div>
        </form>

        <div style={{ display: "none" }}>
          <div ref={receiptRef} />
        </div>

        {/* Preview Modal */}
        {showPreviewModal && (
          <div
            className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50 p-4"
            onClick={() => setShowPreviewModal(false)}
          >
            <div
              className="bg-white rounded-2xl shadow-2xl w-full max-w-[950px] max-h-[95vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center px-6 py-4 border-b border-gray-200">
                <div className="flex items-center gap-2">
                  <span className="text-lg font-semibold text-gray-800">
                    Receipt Preview
                  </span>
                  <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-1 rounded-full font-medium">
                    Preview Only
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPreviewModal(false);
                      handleDownloadPDF();
                    }}
                    disabled={isGeneratingPDF || !memberExists}
                    className={`px-6 py-2 bg-gradient-to-r from-yellow-400 via-purple-500 to-purple-600 text-white text-sm font-semibold rounded-full hover:opacity-90 transition ${
                      isGeneratingPDF || !memberExists
                        ? "opacity-50 cursor-not-allowed"
                        : ""
                    }`}
                  >
                    {isGeneratingPDF ? "Generating..." : "Generate PDF"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPreviewModal(false)}
                    className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 text-lg font-bold"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto flex-1 p-6 bg-gray-100">
                <div
                  style={{
                    width: "210mm",
                    minHeight: "297mm",
                    margin: "0 auto",
                    backgroundColor: "#ffffff",
                    padding: "6px 6px",
                    boxSizing: "border-box",
                    boxShadow: "0 4px 20px rgba(0,0,0,0.15)",
                  }}
                >
                  <ReceiptContent />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReceiptForm;