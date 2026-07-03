import { Request, Response } from 'express';
import { DiagnosticsService } from '../services/diagnostics.service.js';

export class DiagnosticsController {
  /**
   * Run system diagnostics and return a detailed report
   */
  public static async handleDiagnostics(req: Request, res: Response): Promise<void> {
    try {
      const report = await DiagnosticsService.runDiagnostics();
      res.status(200).json({ success: true, report });
    } catch (error: any) {
      console.error('[DiagnosticsController] Diagnostics failed:', error);
      res.status(500).json({ success: false, error: error.message || 'Diagnostics check failed.' });
    }
  }
}
