import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type {
  CompositeScreenProps,
  NavigatorScreenParams,
} from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Id } from '../api/endpoints';

/** The tabs, which follow the employee's roles (see TabNavigator). */
export type TabParamList = {
  Visits: undefined;
  Attendance: undefined;
  Clients: undefined;
  Chat: undefined;
  Profile: undefined;
};

/**
 * Every screen on the root stack and the params it takes. A form that edits a record takes
 * the record's id; a new one takes the client (and, for a document, what it starts from).
 */
export type RootStackParamList = {
  // Signing in
  Welcome: undefined;
  Login: undefined;
  ForgotPassword: { email?: string } | undefined;
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  Notifications: undefined;

  // Field staff: visits, clocking in and out, checklists, supplies, leave
  Visit: { visitId: Id };
  Checklist: { visitId: Id; title?: string };
  CrewSchedule: undefined;
  SupplyRequests:
    | { visitId?: Id; title?: string; canAsk?: boolean }
    | undefined;
  SupplyRequest: { requestId: Id };
  AskSupplies: { visitId: Id; title?: string };
  Leaves: undefined;
  ApplyLeave: undefined;

  // BDMs and salespeople: clients and the client flow
  Client: { clientId: Id; name?: string | null };
  ClientForm: { clientId?: Id; clientName?: string | null } | undefined;
  SheetForm: {
    clientId: Id;
    clientName?: string | null;
    clientType?: string | null;
    sheetId?: Id;
  };
  ScopeDetails: {
    clientId: Id;
    clientName?: string | null;
    sheetId?: Id;
    scopeId?: Id;
  };
  Scope: { scopeId: Id };
  Calculator: { clientId: Id; clientName?: string | null; scopeId?: Id };
  Calculation: { calculationId: Id; clientId?: Id; clientName?: string | null };
  Estimate: { estimateId: Id };
  EstimateForm: {
    clientId?: Id;
    clientName?: string | null;
    estimateId?: Id;
    scopeId?: Id;
    calculationId?: Id;
    bidId?: Id;
  };
  EstimateScope: { estimateId: Id };
  Quote: { quoteId: Id };
  QuoteForm: {
    clientId?: Id;
    clientName?: string | null;
    quoteId?: Id;
    estimateId?: Id;
    calculationId?: Id;
    scopeId?: Id;
  };
  ServiceRequest: { requestId: Id };
  ServiceRequestForm: {
    clientId?: Id;
    clientName?: string | null;
    requestId?: Id;
    estimateId?: Id;
    quoteId?: Id;
  };
  Contract: { contractId: Id };
  ContractForm: {
    clientId?: Id;
    clientName?: string | null;
    contractId?: Id;
    estimateId?: Id;
  };
  // A guest's repeating booking has no client.
  BookingForm: {
    clientId?: Id;
    clientName?: string | null;
    visitId?: Id;
    seriesId?: Id;
  };
  Series: { seriesId: Id };
  Invoice: { invoiceId: Id };
  InvoiceForm: {
    clientId: Id;
    clientName?: string | null;
    invoiceId?: Id;
    contractId?: Id;
  };

  // Everyone
  ChatThread: { groupId: Id; title?: string };
  EditProfile: undefined;
  ChangePassword: undefined;
  About: undefined;
};

/** A stack screen's props: navigation and its route, with its params. */
export type RootScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;

/** A tab's props: it can also open any stack screen. */
export type TabScreenProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;

// useNavigation() and Link know the routes without being told.
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
