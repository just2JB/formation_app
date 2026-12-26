const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 12월 26일 → "Dec 26" */
export const day = (m, d) => `${MONTHS[m - 1]} ${d}`;
