import mergePdf from "./merge-pdf.js";
import splitPdf from "./split-pdf.js";
import compressPdf from "./compress-pdf.js";
import pdfToJpg from "./pdf-to-jpg.js";
import wordToPdf from "./word-to-pdf.js";
import jpgToPdf from "./jpg-to-pdf.js";
import backgroundRemover from "./background-remover.js";
import resizeImage from "./resize-image.js";
import jsonFormatter from "./json-formatter.js";
import characterCounter from "./character-counter.js";

export const competitorToolTests = {
  [mergePdf.tool]: mergePdf,
  [splitPdf.tool]: splitPdf,
  [compressPdf.tool]: compressPdf,
  [pdfToJpg.tool]: pdfToJpg,
  [wordToPdf.tool]: wordToPdf,
  [jpgToPdf.tool]: jpgToPdf,
  [backgroundRemover.tool]: backgroundRemover,
  [resizeImage.tool]: resizeImage,
  [jsonFormatter.tool]: jsonFormatter,
  [characterCounter.tool]: characterCounter,
};
