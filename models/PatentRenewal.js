/**
 * PatentRenewal — tracks maintenance fees / renewal annuities for granted patents.
 *
 * Renewal schedules by jurisdiction:
 *   India : annual from year 2 → year 20 (counted from filing date)
 *   USA   : 3 windows — 3.5yr, 7.5yr, 11.5yr from grant date
 *   PCT   : follows India schedule once the patent enters national phase
 *
 * Records are auto-generated when a Case moves to GRANTED status.
 */

const mongoose = require('mongoose')
const { Schema } = mongoose

const PatentRenewalSchema = new Schema(
  {
    caseId:        { type: Schema.Types.ObjectId, ref: 'Case',     required: true },
    patentNumber:  { type: String, trim: true },
    jurisdiction:  { type: String, enum: ['india', 'usa', 'pct', 'other'], required: true },

    // Which annuity / window this record represents
    // India: 2, 3, 4 … 20 (year number)
    // USA  : 3.5, 7.5, 11.5 (stored as 3, 7, 11 for simplicity)
    renewalYear:   { type: Number, required: true },  // year index

    // Hard government deadline (last day to pay without fine)
    dueDate:       { type: Date, required: true },

    // Internal soft deadline (we aim to pay 30 days early)
    internalDueDate: { type: Date },

    // Fee amount
    maintenanceFee: { type: Number, default: 0 },
    currency:       { type: String, default: 'INR' },

    // Payment tracking
    status: {
      type: String,
      enum: ['upcoming', 'due', 'paid', 'overdue', 'waived', 'lapsed'],
      default: 'upcoming'
    },

    paidDate:   { type: Date },
    paidAmount: { type: Number },
    paymentId:  { type: Schema.Types.ObjectId, ref: 'Payment' },  // link to invoice

    // Linked deadline (for reminder engine)
    deadlineId: { type: Schema.Types.ObjectId, ref: 'Deadline' },

    // Reminders sent
    remindersSent: {
      at90Days: Date,
      at30Days: Date,
      at7Days:  Date,
      overdue:  Date
    },

    // Notes
    notes: { type: String, trim: true },

    // Auditing
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true }
)

PatentRenewalSchema.index({ caseId: 1, jurisdiction: 1, renewalYear: 1 }, { unique: true })
PatentRenewalSchema.index({ dueDate: 1, status: 1 })
PatentRenewalSchema.index({ status: 1 })

module.exports = mongoose.models.PatentRenewal || mongoose.model('PatentRenewal', PatentRenewalSchema)
