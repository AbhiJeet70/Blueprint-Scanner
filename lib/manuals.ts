/** Item number, part number, description and quantity, as printed. */
export type Part = [item: string, number: string, description: string, quantity: string];
/** One parts-list page. */
export type Passage = {
  id: string;
  manual: string;
  /** Page in the PDF file, counted from 1. */
  page: number;
  figure: string;
  title: string;
  parts: Part[];
};

/** All four are marked "Approved for public release; distribution is unlimited". */
export const MANUALS = [
  { id: "data-1", number: "TM 9-2320-280-24P", name: "M998 Humvee" },
  { id: "data-2", number: "TM 9-2320-360-24P", name: "M1070 heavy tractor" },
  { id: "data-6", number: "TM 9-2320-272-24P-1", name: "M939 5-ton truck" },
  { id: "data-9", number: "TM 9-2320-283-24P", name: "M915 line-haul tractor" },
];

const FILES = "https://huggingface.co/datasets/enginuity2025/enginuity-bench/blob/main/task-1-component-identification/pdfs";
export const pdfLink = (manual: string) => `${FILES}/${manual}.pdf`;
