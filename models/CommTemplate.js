const mongoose = require('mongoose')

const commTemplateSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  category: {
    type: String,
    enum: ['case_update', 'office_action', 'renewal', 'general'],
    required: true
  },
  subject: {
    type: String,
    required: true,
    trim: true
  },
  // Body supports {{variable}} placeholders:
  // {{clientName}}, {{caseNumber}}, {{patentTitle}}, {{status}}, {{dueDate}},
  // {{jurisdiction}}, {{renewalYear}}, {{fee}}, {{currency}}, {{agentName}}
  body: {
    type: String,
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isDefault: {
    type: Boolean,
    default: false
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, { timestamps: true })

commTemplateSchema.index({ category: 1, isActive: 1 })

module.exports = mongoose.model('CommTemplate', commTemplateSchema)
