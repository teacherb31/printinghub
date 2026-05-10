export const MAX_FILE_SIZE = 50 * 1024 * 1024;

export const ACCEPTED_FILES = {
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "application/pdf": "PDF",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
};

export const PAYMENT_METHODS = [
  "GCash",
  "Maya",
  "Credit/Debit Card",
  "Bank Transfer",
  "Cash on Pickup",
];

export const PAYMENT_STATUSES = ["Unpaid", "Paid", "Payment Verification Pending"];
export const ORDER_STATUSES = ["Pending", "Printing", "Ready for Pickup", "Completed"];
export const PAPER_SIZES = ["Short bond", "Long bond"];
export const COLOR_MODES = ["Black and white", "Colored"];
