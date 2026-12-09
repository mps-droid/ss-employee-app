import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import ApplyLeaveScreen from '../screens/attendance/ApplyLeaveScreen';
import LeavesScreen from '../screens/attendance/LeavesScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import LoginScreen from '../screens/auth/LoginScreen';
import SplashScreen from '../screens/auth/SplashScreen';
import ChatThreadScreen from '../screens/chat/ChatThreadScreen';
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
import NotificationsScreen from '../screens/notifications/NotificationsScreen';
import AboutScreen from '../screens/profile/AboutScreen';
import ChangePasswordScreen from '../screens/profile/ChangePasswordScreen';
import EditProfileScreen from '../screens/profile/EditProfileScreen';
import AskSuppliesScreen from '../screens/supplies/AskSuppliesScreen';
import SupplyRequestScreen from '../screens/supplies/SupplyRequestScreen';
import SupplyRequestsScreen from '../screens/supplies/SupplyRequestsScreen';
import ChecklistScreen from '../screens/visits/ChecklistScreen';
import CrewScheduleScreen from '../screens/visits/CrewScheduleScreen';
import VisitScreen from '../screens/visits/VisitScreen';
import { colors } from '../theme';
import TabNavigator from './TabNavigator';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="Welcome"
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen
        name="Welcome"
        component={SplashScreen}
        options={{ animation: 'fade' }}
      />
      <Stack.Screen
        name="Login"
        component={LoginScreen}
        options={{ animation: 'fade' }}
      />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen
        name="Tabs"
        component={TabNavigator}
        options={{ animation: 'fade' }}
      />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />

      {/* Field staff: visits, clocking in and out, checklists, supplies */}
      <Stack.Screen name="Visit" component={VisitScreen} />
      <Stack.Screen name="Checklist" component={ChecklistScreen} />
      <Stack.Screen name="CrewSchedule" component={CrewScheduleScreen} />
      <Stack.Screen name="SupplyRequests" component={SupplyRequestsScreen} />
      <Stack.Screen name="SupplyRequest" component={SupplyRequestScreen} />
      <Stack.Screen name="AskSupplies" component={AskSuppliesScreen} />
      <Stack.Screen name="Leaves" component={LeavesScreen} />
      <Stack.Screen name="ApplyLeave" component={ApplyLeaveScreen} />

      {/* BDMs and salespeople: the client flow, in the order the work goes: the client, the
          site and its tasks, the price, the paperwork, the visits and the bill */}
      <Stack.Screen name="Client" component={ClientScreen} />
      <Stack.Screen name="ClientForm" component={ClientFormScreen} />
      <Stack.Screen name="SheetForm" component={SheetFormScreen} />
      <Stack.Screen name="ScopeDetails" component={ScopeDetailsScreen} />
      <Stack.Screen name="Scope" component={ScopeScreen} />
      <Stack.Screen name="Calculator" component={CalculatorScreen} />
      <Stack.Screen name="Calculation" component={CalculationScreen} />
      <Stack.Screen name="Estimate" component={EstimateScreen} />
      <Stack.Screen name="EstimateForm" component={EstimateFormScreen} />
      <Stack.Screen name="EstimateScope" component={EstimateScopeScreen} />
      <Stack.Screen name="Quote" component={QuoteScreen} />
      <Stack.Screen name="QuoteForm" component={QuoteFormScreen} />
      <Stack.Screen name="ServiceRequest" component={ServiceRequestScreen} />
      <Stack.Screen
        name="ServiceRequestForm"
        component={ServiceRequestFormScreen}
      />
      <Stack.Screen name="Contract" component={ContractScreen} />
      <Stack.Screen name="ContractForm" component={ContractFormScreen} />
      <Stack.Screen name="BookingForm" component={BookingFormScreen} />
      <Stack.Screen name="Series" component={SeriesScreen} />
      <Stack.Screen name="Invoice" component={InvoiceScreen} />
      <Stack.Screen name="InvoiceForm" component={InvoiceFormScreen} />

      <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="About" component={AboutScreen} />
    </Stack.Navigator>
  );
}
