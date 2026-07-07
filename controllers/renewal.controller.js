/**
 * Patent Renewal Controller
 */

const PatentRenewal = require('../models/PatentRenewal')
const Case          = require('../models/Case')
const Deadline      = require('../models/Deadline')
const logger        = require('../utils/logger')
const { buildRenewalSchedule } = require('../utils/renewalSchedule')

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Create Deadline records for a renewal so the existing reminder engine
 * picks them up automatically.
 */
const createLinkedDeadline = async (renewal, caseId, userId) => {
  const deadline = await Deadline.create({
    caseId,
    type:             'renewal',
    label:            `Patent renewal – ${renewal.jurisdiction.toUpperCase()} Year ${renewal.renewalYear}`,
    statutoryDeadline: renewal.dueDate,
    internalDeadline:  renewal.internalDueDate,
    ownerId:           userId,
    status:            'active'
  })
  return deadline._id
}

// ─── Auto-generate renewals on grant ────────────────────────────────────────

/**
 * Called internally when a case is granted.
 * Generates a full renewal schedule across all jurisdictions on the case.
 *
 * @param {Object} caseDoc  Mongoose Case document (must have jurisdiction, filingDate, grantDate)
 * @param {string} userId   ID of the user who triggered the grant
 */
exports.autoGenerateRenewals = async (caseDoc, userId) => {
  const jurisdictions = Array.isArray(caseDoc.jurisdiction) && caseDoc.jurisdiction.length
    ? caseDoc.jurisdiction
    : ['india']

  const results = []

  for (const jurisdiction of jurisdictions) {
    const schedule = buildRenewalSchedule(
      jurisdiction,
      caseDoc.filingDate,
      caseDoc.grantDate
    )

    for (const item of schedule) {
      // Skip if already exists (idempotent)
      const exists = await PatentRenewal.findOne({
        caseId: caseDoc._id,
        jurisdiction,
        renewalYear: item.renewalYear
      })
      if (exists) continue

      // Status: if due date is in the past it's already overdue
      const now = new Date()
      const status = item.dueDate < now ? 'overdue' : 'upcoming'

      const renewal = await PatentRenewal.create({
        caseId:         caseDoc._id,
        patentNumber:   caseDoc.patentNumber,
        jurisdiction,
        renewalYear:    item.renewalYear,
        dueDate:        item.dueDate,
        internalDueDate: item.internalDueDate,
        maintenanceFee: item.maintenanceFee,
        currency:       item.currency,
        status,
        createdBy:      userId
      })

      // Create deadline for reminder engine
      try {
        const deadlineId = await createLinkedDeadline(renewal, caseDoc._id, userId)
        renewal.deadlineId = deadlineId
        await renewal.save()
      } catch (err) {
        logger.warn('Could not create deadline for renewal:', err.message)
      }

      results.push(renewal)
    }
  }

  logger.info(`Auto-generated ${results.length} renewal records for case ${caseDoc._id}`)
  return results
}

// ─── REST handlers ───────────────────────────────────────────────────────────

/**
 * GET /api/v1/renewals/case/:caseId
 * List all renewals for a case, grouped by jurisdiction.
 */
exports.getRenewalsByCase = async (req, res) => {
  try {
    const renewals = await PatentRenewal.find({ caseId: req.params.caseId })
      .sort({ jurisdiction: 1, renewalYear: 1 })
      .populate('paymentId', 'invoiceNumber amount status')

    res.json({ success: true, data: renewals })
  } catch (err) {
    logger.error('getRenewalsByCase:', err)
    res.status(500).json({ success: false, message: 'Failed to fetch renewals' })
  }
}

/**
 * POST /api/v1/renewals/generate/:caseId
 * Manually trigger renewal schedule generation for a case.
 */
exports.generateRenewals = async (req, res) => {
  try {
    const caseDoc = await Case.findById(req.params.caseId)
    if (!caseDoc) return res.status(404).json({ success: false, message: 'Case not found' })

    if (!caseDoc.filingDate && !caseDoc.grantDate) {
      return res.status(400).json({
        success: false,
        message: 'Case must have a filing date or grant date to generate renewals'
      })
    }

    const renewals = await exports.autoGenerateRenewals(caseDoc, req.user.id)

    res.status(201).json({
      success: true,
      message: `Generated ${renewals.length} renewal records`,
      data: renewals
    })
  } catch (err) {
    logger.error('generateRenewals:', err)
    res.status(500).json({ success: false, message: 'Failed to generate renewals' })
  }
}

/**
 * PATCH /api/v1/renewals/:id/pay
 * Mark a renewal as paid.
 */
exports.markPaid = async (req, res) => {
  try {
    const { paidAmount, paymentId, notes } = req.body

    const renewal = await PatentRenewal.findById(req.params.id)
    if (!renewal) return res.status(404).json({ success: false, message: 'Renewal not found' })

    renewal.status    = 'paid'
    renewal.paidDate  = new Date()
    renewal.paidAmount = paidAmount ?? renewal.maintenanceFee
    if (paymentId) renewal.paymentId = paymentId
    if (notes)     renewal.notes     = notes
    renewal.updatedBy = req.user.id

    // Mark linked deadline as complete
    if (renewal.deadlineId) {
      await Deadline.findByIdAndUpdate(renewal.deadlineId, {
        status:      'completed',
        completedAt: new Date(),
        completedBy: req.user.id
      })
    }

    await renewal.save()

    logger.info(`Renewal ${renewal._id} marked paid`)
    res.json({ success: true, message: 'Renewal marked as paid', data: renewal })
  } catch (err) {
    logger.error('markPaid:', err)
    res.status(500).json({ success: false, message: 'Failed to mark paid' })
  }
}

/**
 * PATCH /api/v1/renewals/:id/waive
 * Mark a renewal as waived (patent abandoned in that jurisdiction).
 */
exports.waiveRenewal = async (req, res) => {
  try {
    const { notes } = req.body
    const renewal = await PatentRenewal.findById(req.params.id)
    if (!renewal) return res.status(404).json({ success: false, message: 'Renewal not found' })

    renewal.status    = 'waived'
    renewal.notes     = notes || 'Patent abandoned in this jurisdiction'
    renewal.updatedBy = req.user.id

    if (renewal.deadlineId) {
      await Deadline.findByIdAndUpdate(renewal.deadlineId, { status: 'completed' })
    }

    await renewal.save()
    res.json({ success: true, message: 'Renewal waived', data: renewal })
  } catch (err) {
    logger.error('waiveRenewal:', err)
    res.status(500).json({ success: false, message: 'Failed to waive renewal' })
  }
}

/**
 * GET /api/v1/renewals/upcoming
 * Get all renewals due in the next N days (default 90), across all cases.
 */
exports.getUpcoming = async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 90
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() + days)

    const renewals = await PatentRenewal.find({
      status:  { $in: ['upcoming', 'due', 'overdue'] },
      dueDate: { $lte: cutoff }
    })
      .sort({ dueDate: 1 })
      .populate('caseId', 'caseNumber patentNumber')

    res.json({ success: true, data: renewals })
  } catch (err) {
    logger.error('getUpcoming:', err)
    res.status(500).json({ success: false, message: 'Failed to fetch upcoming renewals' })
  }
}

/**
 * Cron helper — called by deadline engine to flip 'upcoming' → 'due' → 'overdue'.
 * Safe to call repeatedly; idempotent.
 */
exports.syncRenewalStatuses = async () => {
  const now = new Date()
  const thirtyDaysAhead = new Date(now)
  thirtyDaysAhead.setDate(now.getDate() + 30)

  // upcoming → due (within 30 days)
  await PatentRenewal.updateMany(
    { status: 'upcoming', dueDate: { $lte: thirtyDaysAhead, $gte: now } },
    { $set: { status: 'due' } }
  )

  // due/upcoming → overdue
  await PatentRenewal.updateMany(
    { status: { $in: ['upcoming', 'due'] }, dueDate: { $lt: now } },
    { $set: { status: 'overdue' } }
  )

  logger.debug('Renewal status sync complete')
}
