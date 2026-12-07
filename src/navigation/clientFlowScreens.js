import ClientFormScreen from '../screens/clients/ClientFormScreen';
import ClientScreen from '../screens/clients/ClientScreen';
import BookingFormScreen from '../screens/clients/bookings/BookingFormScreen';
import SeriesScreen from '../screens/clients/bookings/SeriesScreen';
import CalculationScreen from '../screens/clients/calculator/CalculationScreen';
import CalculatorScreen from '../screens/clients/calculator/CalculatorScreen';
import ContractFormScreen from '../screens/clients/contracts/ContractFormScreen';
import ContractScreen from '../screens/clients/contracts/ContractScreen';
import EstimateFormScreen from '../screens/clients/estimates/EstimateFormScreen';
import EstimateScopeScreen from '../screens/clients/estimates/EstimateScopeScreen';
import EstimateScreen from '../screens/clients/estimates/EstimateScreen';
import InvoiceFormScreen from '../screens/clients/invoices/InvoiceFormScreen';
import InvoiceScreen from '../screens/clients/invoices/InvoiceScreen';
import QuoteFormScreen from '../screens/clients/quotes/QuoteFormScreen';
import QuoteScreen from '../screens/clients/quotes/QuoteScreen';
import ServiceRequestFormScreen from '../screens/clients/requests/ServiceRequestFormScreen';
import ServiceRequestScreen from '../screens/clients/requests/ServiceRequestScreen';
import ScopeDetailsScreen from '../screens/clients/scopes/ScopeDetailsScreen';
import ScopeScreen from '../screens/clients/scopes/ScopeScreen';
import SheetFormScreen from '../screens/clients/sheets/SheetFormScreen';

// The client flow's screens for BDMs and salespeople, registered on the root stack, in the
// order the work goes: the client, the site and its tasks, the price, the paperwork, the
// visits and the bill.
export const clientFlowScreens = [
  { name: 'Client', component: ClientScreen },
  { name: 'ClientForm', component: ClientFormScreen },
  { name: 'SheetForm', component: SheetFormScreen },
  { name: 'ScopeDetails', component: ScopeDetailsScreen },
  { name: 'Scope', component: ScopeScreen },
  { name: 'Calculator', component: CalculatorScreen },
  { name: 'Calculation', component: CalculationScreen },
  { name: 'Estimate', component: EstimateScreen },
  { name: 'EstimateForm', component: EstimateFormScreen },
  { name: 'EstimateScope', component: EstimateScopeScreen },
  { name: 'Quote', component: QuoteScreen },
  { name: 'QuoteForm', component: QuoteFormScreen },
  { name: 'ServiceRequest', component: ServiceRequestScreen },
  { name: 'ServiceRequestForm', component: ServiceRequestFormScreen },
  { name: 'Contract', component: ContractScreen },
  { name: 'ContractForm', component: ContractFormScreen },
  { name: 'BookingForm', component: BookingFormScreen },
  { name: 'Series', component: SeriesScreen },
  { name: 'Invoice', component: InvoiceScreen },
  { name: 'InvoiceForm', component: InvoiceFormScreen },
];
