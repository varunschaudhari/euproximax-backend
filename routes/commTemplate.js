const express = require('express')
const router  = express.Router()
const { body, param, query } = require('express-validator')
const ctrl = require('../controllers/commTemplate.controller')
const handleValidationErrors = require('../middleware/validate')
const requirePermission = require('../middleware/requirePermission')

const idParam = [param('id').isMongoId().withMessage('Invalid template ID')]

// List all templates
router.get('/',
  requirePermission('CASE', 'READ'),
  [query('category').optional().isIn(['case_update', 'office_action', 'renewal', 'general'])],
  handleValidationErrors,
  ctrl.getAll
)

// Get single template
router.get('/:id',
  requirePermission('CASE', 'READ'),
  idParam, handleValidationErrors,
  ctrl.getById
)

// Create template
router.post('/',
  requirePermission('CASE', 'UPDATE'),
  [
    body('name').notEmpty().trim(),
    body('category').isIn(['case_update', 'office_action', 'renewal', 'general']),
    body('subject').notEmpty().trim(),
    body('body').notEmpty()
  ],
  handleValidationErrors,
  ctrl.create
)

// Update template
router.put('/:id',
  requirePermission('CASE', 'UPDATE'),
  [
    ...idParam,
    body('name').optional().notEmpty().trim(),
    body('category').optional().isIn(['case_update', 'office_action', 'renewal', 'general']),
    body('subject').optional().notEmpty().trim(),
    body('body').optional().notEmpty()
  ],
  handleValidationErrors,
  ctrl.update
)

// Delete template
router.delete('/:id',
  requirePermission('CASE', 'UPDATE'),
  idParam, handleValidationErrors,
  ctrl.remove
)

// Preview a template with case data
router.post('/:id/preview',
  requirePermission('CASE', 'READ'),
  [
    ...idParam,
    body('caseId').optional().isMongoId()
  ],
  handleValidationErrors,
  ctrl.preview
)

// Send to a specific case
router.post('/:id/send/:caseId',
  requirePermission('CASE', 'UPDATE'),
  [
    ...idParam,
    param('caseId').isMongoId().withMessage('Invalid case ID'),
    body('channel').optional().isIn(['email', 'whatsapp', 'in_app'])
  ],
  handleValidationErrors,
  ctrl.send
)

// Bulk send renewal reminders
router.post('/bulk/renewal-reminders',
  requirePermission('CASE', 'UPDATE'),
  [
    body('days').optional().isInt({ min: 1, max: 180 }),
    body('templateId').optional().isMongoId(),
    body('channel').optional().isIn(['email', 'whatsapp', 'in_app'])
  ],
  handleValidationErrors,
  ctrl.bulkRenewalReminders
)

module.exports = router
