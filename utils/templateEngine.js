/**
 * Minimal template renderer.
 * Replaces {{key}} tokens with values from a data object.
 * Missing keys are replaced with an empty string.
 */
const render = (template, data = {}) =>
  template.replace(/\{\{(\w+)\}\}/g, (_, key) =>
    data[key] !== undefined && data[key] !== null ? String(data[key]) : ''
  )

/**
 * Build a variable map from a Case document (populated with crmClient).
 */
const caseVars = (caseDoc, extra = {}) => {
  const client = caseDoc.crmClient || {}
  const contact = client.primaryContact || {}
  return {
    clientName:   contact.name || client.companyName || 'Client',
    caseNumber:   caseDoc.caseNumber || '',
    patentTitle:  caseDoc.title || caseDoc.patentTitle || '',
    status:       caseDoc.status || '',
    jurisdiction: Array.isArray(caseDoc.jurisdiction)
      ? caseDoc.jurisdiction.join(', ')
      : (caseDoc.jurisdiction || ''),
    filingDate:   caseDoc.filingDate ? new Date(caseDoc.filingDate).toLocaleDateString('en-IN') : '',
    grantDate:    caseDoc.grantDate  ? new Date(caseDoc.grantDate).toLocaleDateString('en-IN')  : '',
    agentName:    caseDoc.assignedTo?.name || 'the patent team',
    ...extra
  }
}

module.exports = { render, caseVars }
