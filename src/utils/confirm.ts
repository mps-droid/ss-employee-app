import { Alert } from 'react-native';

// Asks before something that changes a record; resolves to true when the person goes ahead.
export const confirm = ({
  title,
  message,
  action = 'OK',
  destructive = false,
}: {
  title: string;
  message?: string;
  action?: string;
  destructive?: boolean;
}) =>
  new Promise<boolean>(resolve =>
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        {
          text: action,
          style: destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
