/**
 * Office Action Controller
 * Handles creation, update, and management of patent office communications
 */

const OfficeAction = require('../models/OfficeAction')
const Case = require('../models/Case')
const Deadline = require('../models/Deadline')
const logger = require('../utils/logger')

// Helper: Calculate response deadline based on jurisdiction
const calculateDeadline = (receivedDate, jurisdiction) => {
  const date = new Date(receivedDate)
  let daysToRespond = 180 // Default: India = 6 months

  switch (jurisdiction) {
    case 'usa':
      daysToRespond = 90 // 3 months
      break
    case 'pct':
      daysToRespond = 120 // 4 months
      break
    case 'india':
    default:
      daysToRespond = 180 // 6 months
  }

  date.setDate(date.getDate() + daysToRespond)
  return { deadline: date, daysToRespond }
}

/**
 * POST /api/v1/office-actions
 * Create a new office action record
 */
exports.createOfficeAction = async (req, res) => {
  try {
    const { caseId, type, receivedDate, jurisdiction, summary, documentId } = req.body
    const userId = req.user.id

    // Verify case exists
    const caseDoc = await Case.findById(caseId)
    if (!caseDoc) {
      return res.status(404).json({
        success: false,
        message: 'Case not found'
      })
    }

    // Calculate deadline
    const { deadline, daysToRespond } = calculateDeadline(receivedDate, jurisdiction)

    // Create office action
    const officeAction = new OfficeAction({
      caseId,
      type,
      receivedDate: new Date(receivedDate),
      receivedBy: userId,
      jurisdiction: jurisdiction || 'india',
      summary,
      documentId,
      responseDeadline: deadline,
      daysToRespond,
      status: 'received'
    })

    await officeAction.save()

    // Create corresponding deadline for tracking
    const caseDeadline = new Deadline({
      caseId,
      type: 'office_action_response',
      label: `Response to ${type}: ${summary ? summary.substring(0, 50) : 'Office Action'}`,
      statutoryDeadline: deadline,
      internalDeadline: new Date(deadline.getTime() - 14 * 24 * 60 * 60 * 1000), // 2 weeks before
      ownerId: userId,
      status: 'active'
    })

    await caseDeadline.save()

    // Link deadline to office action
    officeAction.deadlineId = caseDeadline._id
    await officeAction.save()

    // Auto-update case status if needed
    if (caseDoc.status === 'EXAMINATION_IN_PROGRESS' && type === 'final_rejection') {
      caseDoc.status = 'FINAL_REJECTION_RECEIVED'
      await caseDoc.save()
    }

    logger.info(`Office action created: ${officeAction._id} for case ${caseId}`)

    res.status(201).json({
      success: true,
      message: 'Office action recorded',
      data: officeAction
    })
  } catch (error) {
    logger.error('Error creating office action:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to create office action',
      error: error.message
    })
  }
}

/**
 * GET /api/v1/office-actions/case/:caseId
 * Get all office actions for a case
 */
exports.getOfficeActionsByCase = async (req, res) => {
  try {
    const { caseId } = req.params

    const officeActions = await OfficeAction.find({ caseId })
      .populate('receivedBy', 'name email')
      .populate('response.draftedBy', 'name email')
      .populate('response.internalReviewedBy', 'name email')
      .populate('response.filedBy', 'name email')
      .populate('internalNotes.createdBy', 'name email')
      .sort({ receivedDate: -1 })

    res.json({
      success: true,
      data: officeActions
    })
  } catch (error) {
    logger.error('Error fetching office actions:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to fetch office actions'
    })
  }
}

/**
 * GET /api/v1/office-actions/:id
 * Get single office action
 */
exports.getOfficeActionById = async (req, res) => {
  try {
    const { id } = req.params

    const officeAction = await OfficeAction.findById(id)
      .populate('caseId', 'caseNumber')
      .populate('receivedBy', 'name email')
      .populate('response.draftedBy', 'name email')
      .populate('response.internalReviewedBy', 'name email')
      .populate('response.filedBy', 'name email')
      .populate('internalNotes.createdBy', 'name email')

    if (!officeAction) {
      return res.status(404).json({
        success: false,
        message: 'Office action not found'
      })
    }

    res.json({
      success: true,
      data: officeAction
    })
  } catch (error) {
    logger.error('Error fetching office action:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to fetch office action'
    })
  }
}

/**
 * PATCH /api/v1/office-actions/:id/draft-response
 * Draft a response to office action
 */
exports.draftResponse = async (req, res) => {
  try {
    const { id } = req.params
    const { responseType, draftNotes, documentId } = req.body
    const userId = req.user.id

    const officeAction = await OfficeAction.findById(id)
    if (!officeAction) {
      return res.status(404).json({
        success: false,
        message: 'Office action not found'
      })
    }

    // Update response draft
    officeAction.response = {
      ...officeAction.response,
      responseType,
      draftedAt: new Date(),
      draftedBy: userId,
      draftNotes
    }

    officeAction.status = 'under_review'
    await officeAction.save()

    logger.info(`Response drafted for office action: ${id}`)

    res.json({
      success: true,
      message: 'Response drafted successfully',
      data: officeAction
    })
  } catch (error) {
    logger.error('Error drafting response:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to draft response'
    })
  }
}

/**
 * PATCH /api/v1/office-actions/:id/review-response
 * Internal review of drafted response
 */
exports.reviewResponse = async (req, res) => {
  try {
    const { id } = req.params
    const { approved, reviewComments } = req.body
    const userId = req.user.id

    const officeAction = await OfficeAction.findById(id)
    if (!officeAction) {
      return res.status(404).json({
        success: false,
        message: 'Office action not found'
      })
    }

    officeAction.response.internalReviewAt = new Date()
    officeAction.response.internalReviewedBy = userId
    officeAction.response.reviewApproved = approved
    officeAction.response.reviewComments = reviewComments

    if (approved) {
      officeAction.status = 'awaiting_response'
    }

    await officeAction.save()

    logger.info(`Response reviewed for office action: ${id}, approved: ${approved}`)

    res.json({
      success: true,
      message: 'Response review completed',
      data: officeAction
    })
  } catch (error) {
    logger.error('Error reviewing response:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to review response'
    })
  }
}

/**
 * PATCH /api/v1/office-actions/:id/file-response
 * Mark response as filed
 */
exports.fileResponse = async (req, res) => {
  try {
    const { id } = req.params
    const { filedDocumentId, filingReference } = req.body
    const userId = req.user.id

    const officeAction = await OfficeAction.findById(id)
    if (!officeAction) {
      return res.status(404).json({
        success: false,
        message: 'Office action not found'
      })
    }

    officeAction.response.filedDate = new Date()
    officeAction.response.filedBy = userId
    officeAction.response.filedDocumentId = filedDocumentId
    officeAction.response.filingReference = filingReference

    officeAction.status = 'response_filed'

    // Add internal note
    officeAction.internalNotes.push({
      body: `Response filed on ${new Date().toLocaleDateString()}`,
      createdBy: userId
    })

    await officeAction.save()

    logger.info(`Response filed for office action: ${id}`)

    res.json({
      success: true,
      message: 'Response marked as filed',
      data: officeAction
    })
  } catch (error) {
    logger.error('Error filing response:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to file response'
    })
  }
}

/**
 * PATCH /api/v1/office-actions/:id/resolve
 * Mark office action as resolved
 */
exports.resolveOfficeAction = async (req, res) => {
  try {
    const { id } = req.params
    const { resolvedStatus, resolutionNotes } = req.body
    const userId = req.user.id

    const officeAction = await OfficeAction.findById(id)
    if (!officeAction) {
      return res.status(404).json({
        success: false,
        message: 'Office action not found'
      })
    }

    officeAction.status = 'resolved'
    officeAction.resolvedAt = new Date()
    officeAction.resolvedBy = userId
    officeAction.resolvedStatus = resolvedStatus
    officeAction.resolutionNotes = resolutionNotes

    // Update linked deadline
    if (officeAction.deadlineId) {
      await Deadline.findByIdAndUpdate(officeAction.deadlineId, {
        status: 'completed',
        completedAt: new Date(),
        completedBy: userId
      })
    }

    // Update case status if granted
    if (resolvedStatus === 'granted') {
      const caseDoc = await Case.findById(officeAction.caseId)
      if (caseDoc && caseDoc.status === 'EXAMINATION_IN_PROGRESS') {
        caseDoc.status = 'GRANTED'
        caseDoc.grantDate = new Date()
        await caseDoc.save()
      }
    }

    await officeAction.save()

    logger.info(`Office action resolved: ${id}, status: ${resolvedStatus}`)

    res.json({
      success: true,
      message: 'Office action resolved',
      data: officeAction
    })
  } catch (error) {
    logger.error('Error resolving office action:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to resolve office action'
    })
  }
}

/**
 * POST /api/v1/office-actions/:id/notes
 * Add internal note to office action
 */
exports.addNote = async (req, res) => {
  try {
    const { id } = req.params
    const { body } = req.body
    const userId = req.user.id

    const officeAction = await OfficeAction.findById(id)
    if (!officeAction) {
      return res.status(404).json({
        success: false,
        message: 'Office action not found'
      })
    }

    officeAction.internalNotes.push({
      body,
      createdBy: userId
    })

    await officeAction.save()

    res.json({
      success: true,
      message: 'Note added',
      data: officeAction
    })
  } catch (error) {
    logger.error('Error adding note:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to add note'
    })
  }
}

/**
 * GET /api/v1/office-actions/overdue
 * Get all overdue office actions
 */
exports.getOverdueOfficeActions = async (req, res) => {
  try {
    const now = new Date()

    const overdueActions = await OfficeAction.find({
      status: { $in: ['received', 'under_review', 'awaiting_response'] },
      responseDeadline: { $lt: now }
    })
      .populate('caseId', 'caseNumber')
      .populate('receivedBy', 'name email')
      .sort({ responseDeadline: 1 })

    res.json({
      success: true,
      data: overdueActions
    })
  } catch (error) {
    logger.error('Error fetching overdue actions:', error)
    res.status(500).json({
      success: false,
      message: 'Failed to fetch overdue actions'
    })
  }
}
