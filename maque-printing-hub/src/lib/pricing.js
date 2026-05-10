const BASE_PRICES = {
  "Black and white": {
    "Short bond": 3,
    "Long bond": 4,
  },
  Colored: {
    "Short bond": 10,
    "Long bond": 12,
  },
};

const FILE_HANDLING_FEE = {
  JPG: 2,
  PNG: 2,
  PDF: 5,
  DOCX: 5,
};

export function calculateEstimate({ colorMode, paperSize, copies, pages, fileType }) {
  const pageCount = Math.max(Number(pages || 1), 1);
  const copyCount = Math.max(Number(copies || 1), 1);
  const unitPrice = BASE_PRICES[colorMode]?.[paperSize] ?? 3;
  const handling = FILE_HANDLING_FEE[fileType] ?? 0;
  return pageCount * copyCount * unitPrice + handling;
}

export function formatPeso(amount) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}
