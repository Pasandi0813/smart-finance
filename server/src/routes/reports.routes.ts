import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, userId } from '../middleware/auth.js';
import { monthStr, parse } from '../middleware/validate.js';
import { currentMonth } from '../utils/dates.js';
import { buildMonthlyReport, renderReportPdf } from '../services/report.js';

const router = Router();
router.use(requireAuth);

const monthQuery = z.object({ month: monthStr.default(() => currentMonth()) });

router.get('/monthly', async (req, res) => {
  const { month } = parse(monthQuery, req.query);
  res.json({ report: await buildMonthlyReport(userId(req), month, req.user!.currency) });
});

router.get('/monthly/pdf', async (req, res) => {
  const { month } = parse(monthQuery, req.query);
  const report = await buildMonthlyReport(userId(req), month, req.user!.currency);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="smart-finance-report-${month}.pdf"`);
  renderReportPdf(report, req.user!.name).pipe(res);
});

export default router;
