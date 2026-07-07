/**
 * Communication Template Controller
 *
 * Manages email/notification templates and sends rendered messages
 * to case clients via the existing Notification model.
 */

const CommTemplate = require('../models/CommTemplate')
const Case         = require('../models/Case')
const Notification = require('../models/Notification')
const PatentRenewal = require('../models/PatentRenewal')
const logger       = require('../utils/logger')
const { render, caseVars } = require('../utils/templateEngine')

const POPULATE_CASE = [
  { path: 'clientId', select: 'name email phone whatsapp' },
  { path: 'assignedPM', select: 'name email' },
  { path: 'assignedAttorney', select: 'name email' }
]

// ─── CRUD ────────────────────────────────────────────────────────────────────

exports.getAll = async (req, res) => {
  try {
    const { category, active } = req.query
    const filter = {}
    if (category) filter.category = category
    if (active !== undefined) filter.isActive = active !== 'false'

    const templates = await CommTemplate.find(filter).sort({ category: 1, name: 1 })
    res.json({ success: true, data: templates })
  } catch (err) {
    logger.error('commTemplate.getAll:', err)
    res.status(500).json({ success: false, message: 'Failed to fetch templates' })
  }
}

exports.getById = async (req, res) => {
  try {
    const template = await CommTemplate.findById(req.params.id)
    if (!template) return res.status(404).json({ success: false, message: 'Template not found' })
    res.json({ success: true, data: template })
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch template' })
  }
}

exports.create = async (req, res) => {
  try {
    const { name, category, subject, body, isActive } = req.body
    const template = await CommTemplate.create({
      name, category, subject, body,
      isActive: isActive !== false,
      createdBy: req.user._id
    })
    res.status(201).json({ success: true, data: template })
  } catch (err) {
    logger.error('commTemplate.create:', err)
    res.status(500).json({ success: false, message: 'Failed to create template' })
  }
}

exports.update = async (req, res) => {
  try {
    const { name, category, subject, body, isActive } = req.body
    const template = await CommTemplate.findByIdAndUpdate(
      req.params.id,
      { name, category, subject, body, isActive, updatedBy: req.user._id },
      { new: true, runValidators: true }
    )
    if (!template) return res.status(404).json({ success: false, message: 'Template not found' })
    res.json({ success: true, data: template })
  } catch (err) {
    logger.error('commTemplate.update:', err)
    res.status(500).json({ success: false, message: 'Failed to update template' })
  }
}

exports.remove = async (req, res) => {
  try {
    const template = await CommTemplate.findById(req.params.id)
    if (!template) return res.status(404).json({ success: false, message: 'Template not found' })
    if (template.isDefault) {
      return res.status(400).json({ success: false, message: 'Cannot delete a default template' })
    }
    await template.deleteOne()
    res.json({ success: true, message: 'Template deleted' })
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete template' })
  }
}

// ─── Preview ─────────────────────────────────────────────────────────────────

/**
 * POST /api/v1/comm-templates/:id/preview
 * Renders template with a specific case's data and returns the result (no send).
 */
exports.preview = async (req, res) => {
  try {
    const template = await CommTemplate.findById(req.params.id)
    if (!template) return res.status(404).json({ success: false, message: 'Template not found' })

    const { caseId, extra } = req.body
    let vars = extra || {}

    if (caseId) {
      const caseDoc = await Case.findById(caseId).populate(POPULATE_CASE)
      if (caseDoc) vars = { ...caseVars(caseDoc), ...vars }
    }

    res.json({
      success: true,
      data: {
        subject: render(template.subject, vars),
        body:    render(template.body,    vars)
      }
    })
  } catch (err) {
    logger.error('commTemplate.preview:', err)
    res.status(500).json({ success: false, message: 'Failed to preview template' })
  }
}

// ─── Send (single case) ──────────────────────────────────────────────────────

/**
 * POST /api/v1/comm-templates/:id/send/:caseId
 * Renders the template with case data and logs a Notification record.
 * In production wire this to your email/WhatsApp transport.
 */
exports.send = async (req, res) => {
  try {
    const template = await CommTemplate.findById(req.params.id)
    if (!template) return res.status(404).json({ success: false, message: 'Template not found' })

    const caseDoc = await Case.findById(req.params.caseId).populate(POPULATE_CASE)
    if (!caseDoc) return res.status(404).json({ success: false, message: 'Case not found' })

    const client = caseDoc.clientId
    if (!client) return res.status(400).json({ success: false, message: 'Case has no client' })

    const extra = req.body.extra || {}
    const vars  = { ...caseVars(caseDoc), ...extra }

    const subject = render(template.subject, vars)
    const body    = render(template.body,    vars)

    const notification = await Notification.create({
      caseId:        caseDoc._id,
      recipientId:   client.userId || null,
      recipientType: 'client',
      channel:       req.body.channel || 'email',
      trigger:       `template:${template._id}`,
      subject,
      body,
      status:  'sent',
      sentAt:  new Date()
    })

    logger.info(`Notification sent for case ${caseDoc.caseNumber} via template "${template.name}"`)
    res.status(201).json({ success: true, message: 'Notification sent', data: notification })
  } catch (err) {
    logger.error('commTemplate.send:', err)
    res.status(500).json({ success: false, message: 'Failed to send notification' })
  }
}

// ─── Bulk send: renewal reminders ────────────────────────────────────────────

/**
 * POST /api/v1/comm-templates/bulk/renewal-reminders
 * Finds all renewals due within `days` days, renders the renewal reminder
 * template for each, and logs Notification records.
 *
 * Body: { days?: number, templateId?: string, channel?: string }
 */
exports.bulkRenewalReminders = async (req, res) => {
  try {
    const days       = parseInt(req.body.days) || 30
    const channel    = req.body.channel || 'email'
    const cutoff     = new Date()
    cutoff.setDate(cutoff.getDate() + days)

    // Find the renewal reminder template
    let template
    if (req.body.templateId) {
      template = await CommTemplate.findById(req.body.templateId)
    } else {
      template = await CommTemplate.findOne({
        category: 'renewal',
        isDefault: true,
        isActive: true
      })
    }
    if (!template) {
      return res.status(404).json({
        success: false,
        message: 'No renewal reminder template found. Create one or pass templateId.'
      })
    }

    const renewals = await PatentRenewal.find({
      status:  { $in: ['upcoming', 'due'] },
      dueDate: { $lte: cutoff }
    }).populate({
      path: 'caseId',
      populate: POPULATE_CASE
    })

    const results = []
    for (const renewal of renewals) {
      const caseDoc = renewal.caseId
      if (!caseDoc || !caseDoc.clientId) continue

      const extra = {
        renewalYear:  renewal.renewalYear,
        dueDate:      new Date(renewal.dueDate).toLocaleDateString('en-IN'),
        fee:          renewal.maintenanceFee.toLocaleString(),
        currency:     renewal.currency,
        jurisdiction: renewal.jurisdiction.toUpperCase()
      }
      const vars    = { ...caseVars(caseDoc), ...extra }
      const subject = render(template.subject, vars)
      const body    = render(template.body,    vars)

      const note = await Notification.create({
        caseId:        caseDoc._id,
        recipientId:   caseDoc.clientId.userId || null,
        recipientType: 'client',
        channel,
        trigger:       'renewal_reminder_bulk',
        subject,
        body,
        status:  'sent',
        sentAt:  new Date()
      })

      // Track that a reminder was sent
      renewal.remindersSent = (renewal.remindersSent || 0) + 1
      await renewal.save()

      results.push({ renewalId: renewal._id, notificationId: note._id, caseNumber: caseDoc.caseNumber })
    }

    logger.info(`Bulk renewal reminders sent: ${results.length}`)
    res.json({
      success: true,
      message: `Sent ${results.length} renewal reminder(s)`,
      data: results
    })
  } catch (err) {
    logger.error('commTemplate.bulkRenewalReminders:', err)
    res.status(500).json({ success: false, message: 'Failed to send bulk reminders' })
  }
}
