const pdfParse = require('pdf-parse');
const { HttpError } = require('../middleware/validate');

async function extractAbstractText(file) {
  if (!file) return { text: '', fileType: 'TEXT', filename: '' };

  const name = file.originalname || '';
  const lower = name.toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (lower.endsWith('.pdf') || mime === 'application/pdf') {
    try {
      const parsed = await pdfParse(file.buffer);
      const text = (parsed.text || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      if (!text) {
        throw new HttpError(400, 'Could not extract readable text from the uploaded PDF.');
      }
      return { text, fileType: 'PDF', filename: name };
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(400, `Failed to parse PDF file: ${err.message}`);
    }
  }

  if (
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    mime.startsWith('text/')
  ) {
    const text = file.buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
    if (!text) {
      throw new HttpError(400, 'Uploaded text file is empty.');
    }
    return { text, fileType: lower.endsWith('.md') ? 'MARKDOWN' : 'TXT', filename: name };
  }

  throw new HttpError(400, 'Unsupported file type. Please upload a PDF or TXT file.');
}

module.exports = { extractAbstractText };
