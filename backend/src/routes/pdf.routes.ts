import { Router } from 'express';
import multer from 'multer';
import { PdfController } from '../controllers/pdf.controller.js';

const router = Router();

// Configure multer to store files in memory as Buffers
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 200 * 1024 * 1024, // 200MB file size limit
  }
});

// Route: POST /api/pdf/upload - upload and parse a PDF
router.post('/pdf/upload', upload.single('file'), PdfController.handleUpload);

// Route: GET /api/pdf/list - list metadata of all loaded PDFs
router.get('/pdf/list', PdfController.handleList);

// Route: DELETE /api/pdf/:id - delete a parsed PDF
router.delete('/pdf/:id', PdfController.handleDelete);

// Route: POST /api/pdf/chat - stream chat responses with PDF context
router.post('/pdf/chat', PdfController.handleChat);

export default router;
