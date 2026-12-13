// The merch admin's tab list as data, for the same reason as adminCalendarTabs.js: the shell and the
// tests read one source, and a stale ?tab= resolves to a working screen instead of an empty one.
export const MERCH_TABS = [
  {
    id: 'items',
    label: 'Items',
    description:
      'Create the drop: photos, price, pre-order or ready stock, choices, the account students pay into, and the pickup note.',
  },
  {
    id: 'orders',
    label: 'Orders',
    description:
      'Confirm payments, reject a receipt, mark orders ready or collected, and export the production, pickup and full lists.',
  },
]

export const DEFAULT_MERCH_TAB = 'items'

export function normalizeMerchTab(value) {
  return MERCH_TABS.some((tab) => tab.id === value) ? value : DEFAULT_MERCH_TAB
}
