import { API_BASE_URL } from '../config/env';

// A record's id, as the server sends it (a number) or as a route param carries it.
export type Id = number | string;

// The app's paths on API v2. Signing in, and the code to reset a forgotten password, live under
// /auth/employee and take no token; everything else lives under /employee and needs one. The
// website's public list of services, under /web, takes no token either.
export const AUTH_BASE_URL = `${API_BASE_URL}/auth/employee`;
export const APP_BASE_URL = `${API_BASE_URL}/employee`;
export const PUBLIC_BASE_URL = `${API_BASE_URL}/web`;

const auth = (path: string) => `${AUTH_BASE_URL}${path}`;
const app = (path: string) => `${APP_BASE_URL}${path}`;
const web = (path: string) => `${PUBLIC_BASE_URL}${path}`;
const seg = (value: Id) => encodeURIComponent(String(value));

export const endpoints = {
  // Signing in and a forgotten password
  login: auth('/login'),
  sendCode: auth('/otp'),
  verifyCode: auth('/verify-otp'),
  forgotPassword: auth('/forgot-password'),

  // The employee's own account
  profile: app('/profile'),
  notificationSetting: app('/profile/notifications'),
  account: app('/account'),
  logout: app('/logout'),
  changePassword: app('/change-password'),

  // Visits (the API calls them bookings)
  visits: app('/bookings'),
  todaysVisits: app('/bookings/today'),
  completedVisits: app('/bookings/completed'),
  visit: (id: Id) => app(`/bookings/${seg(id)}`),
  visitPhotos: (id: Id) => app(`/bookings/${seg(id)}/images`),
  visitPhoto: (photoId: Id) => app(`/visit-images/${seg(photoId)}`),

  // Clocking in and out of a visit, and ending it
  visitAttendance: (id: Id) => app(`/bookings/${seg(id)}/attendance`),
  clockIn: (id: Id) => app(`/bookings/${seg(id)}/clock-in`),
  clockOut: (id: Id) => app(`/bookings/${seg(id)}/clock-out`),
  endVisit: (id: Id) => app(`/bookings/${seg(id)}/end`),
  visitEndTime: (id: Id) => app(`/bookings/${seg(id)}/end-time`),
  crewSchedule: app('/crew-schedule'),
  clockStatus: app('/attendance/status'),
  attendance: app('/attendance'),
  leaveRequests: app('/leave-requests'),

  // Checklists: the supervisor's grading and the QA technician's inspection
  visitChecklist: (id: Id) => app(`/bookings/${seg(id)}/checklist`),
  checklist: (id: Id) => app(`/checklists/${seg(id)}`),
  checklistImages: (id: Id) => app(`/checklists/${seg(id)}/images`),
  checklistSubmit: (id: Id) => app(`/checklists/${seg(id)}/submit`),
  checklistItem: (id: Id) => app(`/checklist-items/${seg(id)}`),
  checklistItemImages: (id: Id) => app(`/checklist-items/${seg(id)}/images`),
  checklistSection: (id: Id) => app(`/checklist-sections/${seg(id)}`),
  checklistImage: (id: Id) => app(`/checklist-images/${seg(id)}`),

  // Supplies and equipment
  visitSupplyRequests: (id: Id) => app(`/bookings/${seg(id)}/supply-requests`),
  supplyRequests: app('/supply-requests'),
  supplyRequest: (id: Id) => app(`/supply-requests/${seg(id)}`),
  cancelSupplyRequest: (id: Id) => app(`/supply-requests/${seg(id)}/cancel`),
  receiveSupplyRequest: (id: Id) => app(`/supply-requests/${seg(id)}/receive`),
  products: app('/products'),
  equipment: app('/equipment'),

  // A BDM's or salesperson's clients, and everything made for them
  clients: app('/clients'),
  client: (id: Id) => app(`/clients/${seg(id)}`),
  clientFlow: (id: Id) => app(`/clients/${seg(id)}/flow`),
  clientAddresses: (id: Id) => app(`/clients/${seg(id)}/addresses`),
  clientAddressPicks: (id: Id) => app(`/clients/${seg(id)}/address-picks`),
  services: web('/services'),
  countries: web('/countries'),
  states: web('/states'),
  cities: web('/cities'),

  // The client's sheets (a walk-through of the site) and scopes of work (what gets cleaned)
  clientSheets: (id: Id) => app(`/clients/${seg(id)}/sheets`),
  sheet: (id: Id) => app(`/client-sheets/${seg(id)}`),
  shareSheet: (id: Id) => app(`/client-sheets/${seg(id)}/share`),
  unshareSheet: (id: Id) => app(`/client-sheets/${seg(id)}/unshare`),
  masterScope: app('/scope'),
  clientScopes: (id: Id) => app(`/clients/${seg(id)}/scopes`),
  scope: (id: Id) => app(`/scopes/${seg(id)}`),
  shareScope: (id: Id) => app(`/scopes/${seg(id)}/share`),
  unshareScope: (id: Id) => app(`/scopes/${seg(id)}/unshare`),
  scopePdf: (id: Id) => app(`/scopes/${seg(id)}/pdf`),
  scopeSections: (id: Id) => app(`/scopes/${seg(id)}/sections`),
  scopeSectionOrder: (id: Id) => app(`/scopes/${seg(id)}/sections/order`),
  scopeSection: (id: Id, sectionId: Id) =>
    app(`/scopes/${seg(id)}/sections/${seg(sectionId)}`),
  scopeSectionItems: (id: Id, sectionId: Id) =>
    app(`/scopes/${seg(id)}/sections/${seg(sectionId)}/items`),
  scopeItemOrder: (id: Id, sectionId: Id) =>
    app(`/scopes/${seg(id)}/sections/${seg(sectionId)}/items/order`),
  scopeItem: (id: Id, itemId: Id) =>
    app(`/scopes/${seg(id)}/items/${seg(itemId)}`),

  // The cost calculator: what a scope of work costs to do, and the bids worked out from it
  costCalculations: app('/cost-calculations'),
  costCalculationDraft: app('/cost-calculations/draft'),
  costCalculation: (id: Id) => app(`/cost-calculations/${seg(id)}`),
  costCalculationBids: (id: Id) => app(`/cost-calculations/${seg(id)}/bids`),
  costCalculationSettings: app('/cost-calculation-settings'),

  // Estimates, sent to the client to sign, with their own copy of the scope of work
  estimates: app('/estimates'),
  estimateDraft: app('/estimates/draft'),
  estimate: (id: Id) => app(`/estimates/${seg(id)}`),
  resendEstimate: (id: Id) => app(`/estimates/${seg(id)}/resend`),
  shareEstimate: (id: Id) => app(`/estimates/${seg(id)}/share`),
  unshareEstimate: (id: Id) => app(`/estimates/${seg(id)}/unshare`),
  estimateScope: (id: Id) => app(`/estimates/${seg(id)}/scope`),
  estimateScopeSections: (id: Id) =>
    app(`/estimates/${seg(id)}/scope/sections`),
  estimateScopeSection: (id: Id, sectionId: Id) =>
    app(`/estimates/${seg(id)}/scope/sections/${seg(sectionId)}`),
  estimateScopeItems: (id: Id) => app(`/estimates/${seg(id)}/scope/items`),
  estimateScopeItem: (id: Id, itemId: Id) =>
    app(`/estimates/${seg(id)}/scope/items/${seg(itemId)}`),

  // Quotes, emailed to the client, and quote drafts
  quotes: app('/quotes'),
  quoteNextRef: app('/quotes/next-ref'),
  quote: (id: Id) => app(`/quotes/${seg(id)}`),
  shareQuote: (id: Id) => app(`/quotes/${seg(id)}/share`),
  unshareQuote: (id: Id) => app(`/quotes/${seg(id)}/unshare`),
  quoteDrafts: app('/quote-drafts'),
  quoteDraft: (id: Id) => app(`/quote-drafts/${seg(id)}`),
  sendQuoteDraft: (id: Id) => app(`/quote-drafts/${seg(id)}/send`),

  // Service requests and contracts, sent to the client to sign
  serviceRequests: app('/service-requests'),
  serviceRequestNextRef: app('/service-requests/next-ref'),
  serviceRequest: (id: Id) => app(`/service-requests/${seg(id)}`),
  shareServiceRequest: (id: Id) => app(`/service-requests/${seg(id)}/share`),
  unshareServiceRequest: (id: Id) =>
    app(`/service-requests/${seg(id)}/unshare`),
  contracts: app('/contracts'),
  contract: (id: Id) => app(`/contracts/${seg(id)}`),
  resendContract: (id: Id) => app(`/contracts/${seg(id)}/resend`),
  shareContract: (id: Id) => app(`/contracts/${seg(id)}/share`),
  unshareContract: (id: Id) => app(`/contracts/${seg(id)}/unshare`),

  // Invoices (BDMs only)
  clientInvoices: (id: Id) => app(`/clients/${seg(id)}/invoices`),
  contractInvoiceDraft: (id: Id) => app(`/contracts/${seg(id)}/invoice-draft`),
  invoices: app('/invoices'),
  invoiceNextRef: app('/invoices/next-ref'),
  invoice: (id: Id) => app(`/invoices/${seg(id)}`),
  sendInvoice: (id: Id) => app(`/invoices/${seg(id)}/send`),
  remindInvoice: (id: Id) => app(`/invoices/${seg(id)}/remind`),
  sendInvoiceBalance: (id: Id) => app(`/invoices/${seg(id)}/send-balance`),
  markInvoicePaid: (id: Id) => app(`/invoices/${seg(id)}/mark-paid`),

  // Booking visits for a client: one visit, or a repeating booking (series)
  bookings: app('/bookings'),
  bookingPreview: app('/bookings/preview'),
  clientBookings: (id: Id) => app(`/clients/${seg(id)}/bookings`),
  clientBookingSeries: (id: Id) => app(`/clients/${seg(id)}/booking-series`),
  bookingSeries: (id: Id) => app(`/booking-series/${seg(id)}`),
  stopBookingSeries: (id: Id) => app(`/booking-series/${seg(id)}/stop`),
  employeeNames: app('/employee-names'),

  // Chat and notifications
  groups: app('/groups'),
  groupMessages: (id: Id) => app(`/groups/${seg(id)}/messages`),
  notifications: app('/notifications'),
  readNotification: (id: Id) => app(`/notifications/${seg(id)}/read`),
  readAllNotifications: app('/notifications/read-all'),
};
