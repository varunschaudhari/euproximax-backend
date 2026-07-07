const express = require('express')
const router  = express.Router()
const { body, param, query } = require('express-validator')
const renewalController = require('../controllers/renewal.controller')
const handleValidationErrors = require('../middleware/validate')
const requirePermission = require('../middleware/requirePermission')

const caseIdParam = [param('caseId').isMongoId().withMessage('Invalid case ID')]
const idParam     = [param('id').isMongoId().withMessage('Invalid renewal ID')]

// List renewals for a case
router.get('/case/:caseId',
  requirePermission('CASE', 'READ'),
  caseIdParam, handleValidationErrors,
  renewalController.getRenewalsByCase
)

// Manually generate renewal schedule for a case
router.post('/generate/:caseId',
  requirePermission('CASE', 'UPDATE'),
  caseIdParam, handleValidationErrors,
  renewalController.generateRenewals
)

// Mark a renewal as paid
router.patch('/:id/pay',
  requirePermission('CASE', 'UPDATE'),
  [
    ...idParam,
    body('paidAmount').optional().isNumeric(),
    body('paymentId').optional().isMongoId(),
    body('notes').optional().trim()
  ],
  handleValidationErrors,
  renewalController.markPaid
)

// Waive a renewal (abandon patent in jurisdiction)
router.patch('/:id/waive',
  requirePermission('CASE', 'UPDATE'),
  [
    ...idParam,
    body('notes').optional().trim()
  ],
  handleValidationErrors,
  renewalController.waiveRenewal
)

// Upcoming renewals across all cases
router.get('/list/upcoming',
  requirePermission('CASE', 'READ'),
  [query('days').optional().isInt({ min: 1, max: 365 })],
  handleValidationErrors,
  renewalController.getUpcoming
)

module.exports = router
