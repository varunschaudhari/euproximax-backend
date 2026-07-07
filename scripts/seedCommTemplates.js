/**
 * Seed default communication templates.
 * Run once: node scripts/seedCommTemplates.js
 */

require('dotenv').config()
const mongoose    = require('mongoose')
const CommTemplate = require('../models/CommTemplate')
const config      = require('../utils/config')

const DEFAULTS = [
  {
    name:     'Case Filed Confirmation',
    category: 'case_update',
    subject:  'Your patent application has been filed — {{caseNumber}}',
    body: `Dear {{clientName}},

We are pleased to inform you that your patent application for "{{patentTitle}}" has been successfully filed.

Case Number : {{caseNumber}}
Filing Date : {{filingDate}}
Jurisdiction: {{jurisdiction}}

Our team will keep you updated at every stage. Please feel free to reach out if you have any questions.

Best regards,
{{agentName}}
EuProximaX IP Services`
  },
  {
    name:     'Office Action Received',
    category: 'office_action',
    subject:  'Office Action received — {{caseNumber}}',
    body: `Dear {{clientName}},

We have received an Office Action from the patent office regarding your application "{{patentTitle}}" ({{caseNumber}}).

Our team is reviewing the action and will prepare a response within the statutory deadline. We may reach out to you for additional technical details.

Best regards,
{{agentName}}
EuProximaX IP Services`
  },
  {
    name:     'Response Filed to Office Action',
    category: 'office_action',
    subject:  'Response submitted for {{caseNumber}}',
    body: `Dear {{clientName}},

We have successfully submitted the response to the Office Action for your patent application "{{patentTitle}}" ({{caseNumber}}).

We will notify you as soon as we receive further communication from the patent office.

Best regards,
{{agentName}}
EuProximaX IP Services`
  },
  {
    name:     'Patent Granted',
    category: 'case_update',
    subject:  'Congratulations! Your patent has been granted — {{caseNumber}}',
    body: `Dear {{clientName}},

We are delighted to inform you that your patent for "{{patentTitle}}" has been officially granted!

Case Number  : {{caseNumber}}
Grant Date   : {{grantDate}}
Jurisdiction : {{jurisdiction}}

Your patent is now in force. Please note that maintenance/renewal fees are due annually to keep the patent in force. Our team will send you timely reminders before each due date.

Congratulations once again!

Best regards,
{{agentName}}
EuProximaX IP Services`
  },
  {
    name:     'Renewal Reminder',
    category: 'renewal',
    isDefault: true,
    subject:  'Renewal fee due for {{caseNumber}} — Year {{renewalYear}} ({{jurisdiction}})',
    body: `Dear {{clientName}},

This is a reminder that the annual renewal fee for your patent "{{patentTitle}}" ({{caseNumber}}) is due.

Renewal Year : {{renewalYear}}
Due Date     : {{dueDate}}
Fee Amount   : {{currency}} {{fee}}
Jurisdiction : {{jurisdiction}}

Please arrange payment at the earliest to avoid lapse of your patent rights. Contact us if you need assistance.

Best regards,
{{agentName}}
EuProximaX IP Services`
  },
  {
    name:     'Renewal Overdue Alert',
    category: 'renewal',
    subject:  'URGENT: Overdue renewal fee — {{caseNumber}} Year {{renewalYear}}',
    body: `Dear {{clientName}},

IMPORTANT: The renewal fee for your patent "{{patentTitle}}" ({{caseNumber}}) was due on {{dueDate}} and has not yet been received.

Renewal Year : {{renewalYear}}
Jurisdiction : {{jurisdiction}}
Fee Amount   : {{currency}} {{fee}}

Failure to pay may result in lapse of your patent rights. Please contact us immediately to arrange payment or discuss your options.

Best regards,
{{agentName}}
EuProximaX IP Services`
  },
  {
    name:     'General Case Update',
    category: 'general',
    subject:  'Update on your patent case {{caseNumber}}',
    body: `Dear {{clientName}},

We would like to update you on the status of your patent application "{{patentTitle}}" ({{caseNumber}}).

Current Status: {{status}}

Please feel free to contact us if you have any questions or require further information.

Best regards,
{{agentName}}
EuProximaX IP Services`
  }
]

async function seed() {
  await mongoose.connect(config.db.uri || process.env.MONGODB_URI)
  console.log('Connected to MongoDB')

  let created = 0
  let skipped = 0

  for (const tpl of DEFAULTS) {
    const exists = await CommTemplate.findOne({ name: tpl.name })
    if (exists) {
      skipped++
      continue
    }
    await CommTemplate.create({ ...tpl, isDefault: tpl.isDefault || false })
    created++
    console.log(`  Created: ${tpl.name}`)
  }

  console.log(`\nDone — ${created} created, ${skipped} already existed.`)
  await mongoose.disconnect()
}

seed().catch(err => {
  console.error(err)
  process.exit(1)
})
