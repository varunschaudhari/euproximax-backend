/**
 * Billing Automation
 *
 * Maps case status transitions to auto-generated Payment milestones.
 * Called from case.controller.js updateStatus after a successful transition.
 *
 * Default amounts (INR) are conservative base fees; attorneys can edit
 * before sending the invoice. All amounts exclude GST (18% applied on send).
 *
 * Only creates a milestone when one with the same caseId+type doesn't
 * already exist (idempotent on repeated transitions).
 */

const Payment = require('../models/Payment')
const logger  = require('./logger')

// Map: newStatus → milestone definition(s) to auto-create
// `daysUntilDue` is from today at the time of creation.
const STATUS_BILLING_MAP = {
  // Phase 2 — Prior Art
  QUALIFIED: [
    { type: 'prior_art_search', milestoneLabel: 'Prior Art Search Fee', amount: 5000, daysUntilDue: 7 }
  ],

  // Phase 3 — Prototype (Track A only)
  PRIOR_ART_CONFIRMED: [
    { type: 'prototype', milestoneLabel: 'Prototype Evaluation Fee', amount: 10000, daysUntilDue: 14, trackOnly: 'A' }
  ],

  // Phase 5 — Drafting (triggered when quote is accepted)
  CLIENT_APPROVED_QUOTE: [
    { type: 'drafting', milestoneLabel: 'Patent Drafting Fee', amount: 25000, daysUntilDue: 14 }
  ],

  // Phase 6 — Filing
  DRAFT_APPROVED_BY_CLIENT: [
    { type: 'filing_govt',         milestoneLabel: 'Government Filing Fee', amount: 8800,  daysUntilDue: 14 },
    { type: 'filing_professional', milestoneLabel: 'Professional Filing Fee', amount: 15000, daysUntilDue: 14 }
  ],

  // Phase 7 — Examination objection response
  FER_RECEIVED: [
    { type: 'objection_response', milestoneLabel: 'Office Action Response Fee', amount: 12000, daysUntilDue: 30 }
  ],

  // Phase 9 — Renewal
  PATENT_ACTIVE: [
    { type: 'renewal_govt',       milestoneLabel: 'Annual Renewal Government Fee', amount: 1600, daysUntilDue: 30 },
    { type: 'renewal_management', milestoneLabel: 'Annual Renewal Management Fee', amount: 3000, daysUntilDue: 30 }
  ]
}

/**
 * Auto-create billing milestones for a given status transition.
 *
 * @param {Object} caseDoc  Populated Case document
 * @param {string} newStatus
 * @param {string} userId   Actor user ID
 */
const autoCreateMilestones = async (caseDoc, newStatus, userId) => {
  const milestones = STATUS_BILLING_MAP[newStatus]
  if (!milestones || milestones.length === 0) return

  const created = []

  for (const m of milestones) {
    // Respect track restriction (e.g. prototype only for Track A)
    if (m.trackOnly && caseDoc.track !== m.trackOnly) continue

    // Idempotent: skip if this type already exists for the case
    const existing = await Payment.findOne({ caseId: caseDoc._id, type: m.type })
    if (existing) {
      logger.debug(`Billing: milestone ${m.type} already exists for case ${caseDoc._id}, skipping`)
      continue
    }

    const gstAmount   = Math.round(m.amount * 0.18 * 100) / 100
    const totalAmount = Math.round((m.amount + gstAmount) * 100) / 100

    const dueDate = new Date()
    dueDate.setDate(dueDate.getDate() + (m.daysUntilDue || 14))

    const payment = await Payment.create({
      caseId:         caseDoc._id,
      clientId:       caseDoc.clientId,
      type:           m.type,
      milestoneLabel: m.milestoneLabel,
      amount:         m.amount,
      currency:       'INR',
      gstPercent:     18,
      gstAmount,
      totalAmount,
      status:         'pending',
      dueDate
    })

    created.push(payment)
    logger.info(`Billing: auto-created ${m.milestoneLabel} for case ${caseDoc.caseNumber} on status ${newStatus}`)
  }

  return created
}

module.exports = { autoCreateMilestones, STATUS_BILLING_MAP }
