const express = require('express')
const router = express.Router()
const { body, param } = require('express-validator')
const officeActionController = require('../controllers/officeAction.controller')
const handleValidationErrors = require('../middleware/validate')
const requirePermission = require('../middleware/requirePermission')

const idParam = [param('id').isMongoId().withMessage('Invalid office action ID')]

/**
 * Create office action
 * POST /api/v1/office-actions
 */
router.post(
  '/',
  requirePermission('CASE', 'UPDATE'),
  [
    body('caseId').isMongoId().withMessage('Valid case ID required'),
    body('type').isIn(['fer', 'office_action', 'final_rejection', 'grant', 'publication_notice', 'other']),
    body('receivedDate').isISO8601().withMessage('Valid date required'),
    body('jurisdiction').optional().isIn(['india', 'usa', 'pct', 'other']),
    body('summary').optional().trim().isLength({ max: 2000 })
  ],
  handleValidationErrors,
  officeActionController.createOfficeAction
)

/**
 * Get all office actions for a case
 * GET /api/v1/office-actions/case/:caseId
 */
router.get(
  '/case/:caseId',
  requirePermission('CASE', 'READ'),
  [param('caseId').isMongoId().withMessage('Invalid case ID')],
  handleValidationErrors,
  officeActionController.getOfficeActionsByCase
)

/**
 * Get single office action
 * GET /api/v1/office-actions/:id
 */
router.get(
  '/:id',
  requirePermission('CASE', 'READ'),
  idParam,
  handleValidationErrors,
  officeActionController.getOfficeActionById
)

/**
 * Draft response to office action
 * PATCH /api/v1/office-actions/:id/draft-response
 */
router.patch(
  '/:id/draft-response',
  requirePermission('CASE', 'UPDATE'),
  [
    ...idParam,
    body('responseType').isIn(['argument', 'amendment', 'submission', 'withdrawal', 'appeal']),
    body('draftNotes').optional().trim()
  ],
  handleValidationErrors,
  officeActionController.draftResponse
)

/**
 * Review drafted response (internal approval)
 * PATCH /api/v1/office-actions/:id/review-response
 */
router.patch(
  '/:id/review-response',
  requirePermission('CASE', 'UPDATE'),
  [
    ...idParam,
    body('approved').isBoolean().withMessage('approved must be boolean'),
    body('reviewComments').optional().trim()
  ],
  handleValidationErrors,
  officeActionController.reviewResponse
)

/**
 * Mark response as filed
 * PATCH /api/v1/office-actions/:id/file-response
 */
router.patch(
  '/:id/file-response',
  requirePermission('CASE', 'UPDATE'),
  [
    ...idParam,
    body('filedDocumentId').optional().isMongoId(),
    body('filingReference').optional().trim()
  ],
  handleValidationErrors,
  officeActionController.fileResponse
)

/**
 * Resolve office action
 * PATCH /api/v1/office-actions/:id/resolve
 */
router.patch(
  '/:id/resolve',
  requirePermission('CASE', 'UPDATE'),
  [
    ...idParam,
    body('resolvedStatus').isIn(['granted', 'rejected', 'allowed', 'further_action_needed', 'abandoned']),
    body('resolutionNotes').optional().trim()
  ],
  handleValidationErrors,
  officeActionController.resolveOfficeAction
)

/**
 * Add internal note
 * POST /api/v1/office-actions/:id/notes
 */
router.post(
  '/:id/notes',
  requirePermission('CASE', 'UPDATE'),
  [
    ...idParam,
    body('body').trim().notEmpty().withMessage('Note body required').isLength({ max: 2000 })
  ],
  handleValidationErrors,
  officeActionController.addNote
)

/**
 * Get overdue office actions
 * GET /api/v1/office-actions/overdue
 */
router.get(
  '/list/overdue',
  requirePermission('CASE', 'READ'),
  officeActionController.getOverdueOfficeActions
)

module.exports = router
