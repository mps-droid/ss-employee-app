import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import ApplyLeaveScreen from '../screens/attendance/ApplyLeaveScreen';
import LeavesScreen from '../screens/attendance/LeavesScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import LoginScreen from '../screens/auth/LoginScreen';
import SplashScreen from '../screens/auth/SplashScreen';
import ChatThreadScreen from '../screens/chat/ChatThreadScreen';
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
import { clientFlowScreens } from './clientFlowScreens';
import TabNavigator from './TabNavigator';

const Stack = createNativeStackNavigator();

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

      {/* BDMs and salespeople: clients and the client flow */}
      {clientFlowScreens.map(screen => (
        <Stack.Screen
          key={screen.name}
          name={screen.name}
          component={screen.component}
        />
      ))}

      <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="About" component={AboutScreen} />
    </Stack.Navigator>
  );
}
