/**
 * OfficeAction — Track patent office communications (FER, office actions, etc.)
 *
 * Captures:
 * - Received office action details
 * - Response deadline (auto-calculated by jurisdiction)
 * - Response filing & internal review
 * - Client communication log
 */

const mongoose = require('mongoose')
const { Schema } = mongoose

const OfficeActionSchema = new Schema(
  {
    caseId: { type: Schema.Types.ObjectId, ref: 'Case', required: true },

    // Office Action Details
    officeActionNumber: { type: String, trim: true }, // e.g., "2026-001-FER"
    type: {
      type: String,
      enum: ['fer', 'office_action', 'final_rejection', 'grant', 'publication_notice', 'other'],
      required: true
    },

    // Received Details
    receivedDate: { type: Date, required: true },
    receivedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // Attorney who received it
    documentId: { type: Schema.Types.ObjectId, ref: 'Document' }, // Official document
    summary: { type: String, trim: true, maxlength: 2000 }, // Key points extracted

    // Deadline (auto-calculated based on jurisdiction)
    responseDeadline: { type: Date }, // When response is due
    deadlineSource: {
      type: String,
      enum: ['statutory', 'internal', 'calculated', 'manual'],
      default: 'calculated'
    },
    jurisdiction: {
      type: String,
      enum: ['india', 'usa', 'pct', 'other'],
      default: 'india'
    },
    daysToRespond: { type: Number, default: 180 }, // Default: India = 6 months = 180 days

    // Response Tracking
    response: {
      responseType: {
        type: String,
        enum: ['argument', 'amendment', 'submission', 'withdrawal', 'appeal', 'none'],
        default: 'none'
      },
      draftedAt: Date,
      draftedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      draftNotes: String,

      // Internal Review
      internalReviewAt: Date,
      internalReviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      reviewComments: String,
      reviewApproved: Boolean,

      // Filed
      filedDate: Date,
      filedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      filedDocumentId: { type: Schema.Types.ObjectId, ref: 'Document' }, // Response document
      filingReference: String // Filing confirmation number if any
    },

    // Status & Resolution
    status: {
      type: String,
      enum: ['received', 'under_review', 'awaiting_response', 'response_filed', 'resolved', 'overdue'],
      default: 'received'
    },

    resolvedAt: Date,
    resolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    resolvedStatus: {
      type: String,
      enum: ['granted', 'rejected', 'allowed', 'further_action_needed', 'abandoned'],
      default: null
    },
    resolutionNotes: String,

    // Communication
    internalNotes: [
      {
        body: String,
        createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
        createdAt: { type: Date, default: Date.now }
      }
    ],

    clientNotifications: [
      {
        type: String,
        enum: ['received', 'deadline_approaching', 'response_filed', 'resolved'],
        sentAt: Date,
        sentBy: { type: Schema.Types.ObjectId, ref: 'User' },
        notes: String
      }
    ],

    // Deadline escalation (for reminders)
    deadlineReminders: {
      reminderSentAt90Days: Date,
      reminderSentAt30Days: Date,
      reminderSentAt7Days: Date,
      overdueWarning: Date
    },

    // Linked deadline (for tracking in main deadline list)
    deadlineId: { type: Schema.Types.ObjectId, ref: 'Deadline' },

    createdAt: { type: Date, default: Date.now }
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' } }
)

// Indexes
OfficeActionSchema.index({ caseId: 1, receivedDate: -1 })
OfficeActionSchema.index({ status: 1, responseDeadline: 1 })
OfficeActionSchema.index({ responseDeadline: 1 })
OfficeActionSchema.index({ receivedBy: 1 })

module.exports = mongoose.models.OfficeAction || mongoose.model('OfficeAction', OfficeActionSchema)
