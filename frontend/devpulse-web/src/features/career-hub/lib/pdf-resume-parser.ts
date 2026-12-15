export interface ParsedResumeFile {
  text: string;
  fileName: string;
  sizeBytes: number;
  pageCount: number;
  isScannedEmpty: boolean;
}

export async function extractTextFromResumeFile(file: File): Promise<ParsedResumeFile> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.txt') || lower.endsWith('.md') || file.type.startsWith('text/')) {
    const raw = (await file.text()).replace(/\r\n/g, '\n').trim();
    return {
      text: raw,
      fileName: file.name,
      sizeBytes: file.size,
      pageCount: 1,
      isScannedEmpty: raw.length < 15,
    };
  }

  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    const [pdfjsLib, workerUrlMod] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]);

    pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrlMod.default;

    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    try {
      const pdf = await loadingTask.promise;
      const maxPages = Math.min(pdf.numPages, 6);
      const pageTexts: string[] = [];

      for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent();
        const strings = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .filter(Boolean);
        pageTexts.push(strings.join(' ').replace(/\s+/g, ' ').trim());
      }

      const combined = pageTexts.filter(Boolean).join('\n\n').trim();
      return {
        text: combined,
        fileName: file.name,
        sizeBytes: file.size,
        pageCount: pdf.numPages,
        isScannedEmpty: combined.length < 20,
      };
    } finally {
      // Destroy the loading task + worker so repeated PDF parses don't leak memory.
      await loadingTask.destroy();
    }
  }

  throw new Error('Please upload a .pdf or .txt resume file.');
}
