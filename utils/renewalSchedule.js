/**
 * Renewal Schedule Utility
 *
 * Calculates all renewal due dates for a patent based on jurisdiction.
 *
 * India  : Annual annuities, years 2–20 from the filing date.
 *          Fees increase each year (simplified flat amounts here).
 * USA    : 3 maintenance fee windows from the grant date:
 *          3.5 yr, 7.5 yr, 11.5 yr (with a 6-month grace period each).
 * PCT    : Once national phase is entered, follows India schedule.
 */

const INDIA_FEE_TABLE = {
  // year → INR fee (natural person / small entity; adjust per your fee schedule)
  2:  1600,  3:  2400,  4:  3200,  5:  4000,  6:  5200,
  7:  6000,  8:  7200,  9:  8400, 10:  9600, 11: 11200,
  12: 12800, 13: 14400, 14: 16000, 15: 17600, 16: 19200,
  17: 20800, 18: 22400, 19: 24000, 20: 25600
}

const USA_WINDOWS = [
  { year: 3,  label: '3.5-year window',  fee: 2000,  currency: 'USD' },
  { year: 7,  label: '7.5-year window',  fee: 3760,  currency: 'USD' },
  { year: 11, label: '11.5-year window', fee: 7700,  currency: 'USD' }
]

/**
 * Add `years` years to a date.
 */
const addYears = (date, years) => {
  const d = new Date(date)
  d.setFullYear(d.getFullYear() + years)
  return d
}

/**
 * Subtract `days` days from a date (used for internal deadline).
 */
const subtractDays = (date, days) => {
  const d = new Date(date)
  d.setDate(d.getDate() - days)
  return d
}

/**
 * Generate India annuity schedule.
 * @param {Date} filingDate
 * @returns {Array<{ renewalYear, dueDate, internalDueDate, maintenanceFee, currency, label }>}
 */
const indiaSchedule = (filingDate) => {
  const schedule = []
  for (let year = 2; year <= 20; year++) {
    const dueDate = addYears(filingDate, year)
    schedule.push({
      renewalYear:    year,
      label:          `Year ${year} annual renewal`,
      dueDate,
      internalDueDate: subtractDays(dueDate, 30),
      maintenanceFee:  INDIA_FEE_TABLE[year] || 0,
      currency:        'INR'
    })
  }
  return schedule
}

/**
 * Generate USA maintenance fee schedule.
 * @param {Date} grantDate
 * @returns {Array}
 */
const usaSchedule = (grantDate) => {
  return USA_WINDOWS.map(w => {
    const dueDate = addYears(grantDate, w.year)
    // USA has a 6-month grace period — dueDate here is the start of the window
    return {
      renewalYear:    w.year,
      label:          w.label,
      dueDate,
      internalDueDate: subtractDays(dueDate, 30),
      maintenanceFee:  w.fee,
      currency:        w.currency
    }
  })
}

/**
 * Generate PCT schedule (follows India once national phase entered).
 * @param {Date} filingDate
 * @returns {Array}
 */
const pctSchedule = (filingDate) => {
  return indiaSchedule(filingDate).map(r => ({
    ...r,
    label: `PCT Year ${r.renewalYear} annual renewal`
  }))
}

/**
 * Main entry point.
 * @param {string} jurisdiction  'india' | 'usa' | 'pct' | 'other'
 * @param {Date}   filingDate    Used for India/PCT
 * @param {Date}   grantDate     Used for USA
 * @returns {Array}
 */
const buildRenewalSchedule = (jurisdiction, filingDate, grantDate) => {
  switch (jurisdiction) {
    case 'usa':
      return grantDate ? usaSchedule(new Date(grantDate)) : []
    case 'pct':
      return filingDate ? pctSchedule(new Date(filingDate)) : []
    case 'india':
    default:
      return filingDate ? indiaSchedule(new Date(filingDate)) : []
  }
}

module.exports = { buildRenewalSchedule }
