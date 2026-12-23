// ═══════════════════════════════════════════════════════════════════════
// js/pdf-viewer.js — Viewer of the scanned sheets, on top of pdf.js
// (loaded as a global from CDN). Runtime state is kept in state.js so it
// can be accessed from navigation/student-modal without circular imports.
//
// The document is whatever obreFitxers() (js/omr/pagines.js) returns: one
// or more PDFs or images behind the subset of the pdf.js API used here.
//
// Which page belongs to a student: the one in stuPages if the optical
// reader (or a saved .xlsx) filled it in; otherwise, the page with the
// same position as the student in stuOrder.
// ═══════════════════════════════════════════════════════════════════════

import {
  getPdfDoc, setPdfDoc,
  getPdfTotalPages, setPdfTotalPages,
  getPdfCurrentPage, setPdfCurrentPage,
  getPdfRenderTask, setPdfRenderTask,
  getPdfResizeTimer, setPdfResizeTimer,
  getCurIdx, getStuOrder, getStuPages, setStuPages,
} from './state.js';
import { obreFitxers } from './omr/pagines.js';

const pdfjsLib = window.pdfjsLib;

export function initPdfWorker() {
  if (pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
}

// Forward-declared by setter: openModal lives in student-modal.js.
let _openModal = () => {};
export function setOpenModalFn(fn) { _openModal = fn; }

/** "Sense PDF" path: just dismiss the prompt and open the student modal. */
export function skipPdf() {
  document.getElementById('pdf-prompt-overlay').classList.add('off');
  _openModal();
}

export async function loadPdfFile(input) {
  const files = [...input.files];
  if (!files.length) return;
  input.value = '';
  try {
    const doc = await obreFitxers(files);
    // Page numbers restored from a saved .xlsx are only good for the same scan.
    if (Math.max(0, ...Object.values(getStuPages())) > doc.numPages) setStuPages({});
    await openDocument(doc, doc.nom);

    // If no student exists yet and the new-student modal isn't showing,
    // open it now so the user has somewhere to type the first code.
    const stuOpen = !document.getElementById('stu-overlay').classList.contains('off');
    if (!stuOpen && getCurIdx() < 0) _openModal();
  } catch (err) {
    alert('Error carregant els fulls: ' + err.message);
  }
}

/** Shows a document next to the grid, at the page of the active student. */
export async function openDocument(doc, name) {
  setPdfDoc(doc);
  setPdfTotalPages(doc.numPages);
  setPdfCurrentPage(0);
  document.body.classList.add('has-pdf');
  document.getElementById('pdf-bar-name').textContent = name;
  document.getElementById('pdf-prompt-overlay').classList.add('off');
  await renderPdfPage(getCurIdx() >= 0 ? pageOfCurrent() : nextFreePage());
}

function pageOfCurrent() {
  const code = getStuOrder()[getCurIdx()];
  return Math.min(getStuPages()[code] || getCurIdx() + 1, getPdfTotalPages());
}

/** Page of the *next* (about-to-be-created) student. */
function nextFreePage() {
  const total = getPdfTotalPages();
  const used  = new Set(Object.values(getStuPages()));
  if (!used.size) return Math.min(getStuOrder().length + 1, total);
  for (let p = 1; p <= total; p++) if (!used.has(p)) return p;
  return total;
}

let _request = 0;  // the last page asked for wins, however long each one takes

export async function renderPdfPage(pageNum) {
  const pdfDoc = getPdfDoc();
  const total  = getPdfTotalPages();
  if (!pdfDoc || pageNum < 1 || pageNum > total) return;

  // Cancel any in-flight render to avoid race conditions.
  const prev = getPdfRenderTask();
  if (prev) { try { prev.cancel(); } catch (_) {} setPdfRenderTask(null); }
  const request = ++_request;

  try {
    const page   = await pdfDoc.getPage(pageNum);
    if (request !== _request) return;
    const canvas = document.getElementById('pdf-canvas');
    const ctx    = canvas.getContext('2d');
    const pane   = document.getElementById('pdf-pane');

    // Available width: pane minus wrap padding (6×2) and border (1×2) = 16.
    const availW = Math.max(100, pane.clientWidth - 16);
    const v1     = page.getViewport({ scale: 1 });
    const dpr    = window.devicePixelRatio || 1;
    // Render at 2× the fit-width scale, then size via CSS for crispness.
    const fitScale = availW / v1.width;
    const viewport = page.getViewport({ scale: fitScale * Math.min(2, dpr + 1) });

    canvas.width  = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    canvas.style.width  = availW + 'px';
    canvas.style.height = Math.round(availW * v1.height / v1.width) + 'px';

    const task = page.render({ canvasContext: ctx, viewport });
    setPdfRenderTask(task);
    await task.promise;
    setPdfRenderTask(null);
    setPdfCurrentPage(pageNum);
    pane.scrollTop = 0;
    document.getElementById('pdf-bar-page').textContent = `Pàg. ${pageNum} / ${total}`;
  } catch (err) {
    if (err && err.name === 'RenderingCancelledException') return;
    console.error('PDF render error:', err);
  }
}

/** Sync the PDF pane to the page corresponding to the active student. */
export function syncPdfToCurrent() {
  if (!getPdfDoc() || getCurIdx() < 0) return;
  const target = pageOfCurrent();
  if (target !== getPdfCurrentPage()) renderPdfPage(target);
}

/** Sync to the page that the *next* (about-to-be-created) student would correspond to. */
export function syncPdfToNextSlot() {
  if (!getPdfDoc()) return;
  const target = nextFreePage();
  if (target !== getPdfCurrentPage()) renderPdfPage(target);
}

/** Re-render on viewport resize (debounced). */
export function initPdfResizeListener() {
  window.addEventListener('resize', () => {
    if (!getPdfDoc() || getPdfCurrentPage() < 1) return;
    clearTimeout(getPdfResizeTimer());
    setPdfResizeTimer(setTimeout(() => renderPdfPage(getPdfCurrentPage()), 150));
  });
}
