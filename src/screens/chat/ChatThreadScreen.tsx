import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type ListRenderItem,
} from 'react-native';
import type { Asset } from 'react-native-image-picker';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  limitToLast,
  onValue,
  query,
  ref,
  serverTimestamp,
  set,
} from '@react-native-firebase/database';
import { Camera, MessagesSquare, SendHorizontal } from '../../components/icons';
import { api } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import { chatDatabase } from '../../api/firebase';
import {
  AppText,
  EmptyState,
  Header,
  ImageViewer,
  Loader,
} from '../../components';
import { useUser } from '../../hooks/useSession';
import type { RootScreenProps } from '../../navigation/types';
import { colors, fonts, layout, radius, space } from '../../theme';
import type { ChatMessage } from '../../types/chat';
import { formatClock, formatDate, timestampMs } from '../../utils/date';
import { errorMessage, logError, notify } from '../../utils/feedback';
import { pickPhotos, toUploadFile } from '../../utils/photos';

// Enough history for the conversation without downloading all of it on every message.
const MESSAGE_LIMIT = 200;
const MAX_PHOTOS = 10;

// The server writes timestamps as numbers; messages from the old app wrote ISO text.
const timeOf = (message: ChatMessage) => timestampMs(message?.timestamp) || 0;

// Firebase hands over whatever was written there: the messages, keyed by their ids.
const toMessages = (snapshotValue: unknown): ChatMessage[] =>
  Object.entries(
    (snapshotValue || {}) as Record<string, Omit<ChatMessage, 'key'>>,
  )
    .map(([key, value]) => ({ key, ...value }))
    .sort((a, b) => timeOf(a) - timeOf(b));

// Photos come as imageUrls, as attachments of type IMAGE, or (old messages) as image_url.
const photosOf = (message: ChatMessage): string[] => {
  const urls = new Set<string | undefined>();
  (Array.isArray(message?.imageUrls) ? message.imageUrls : []).forEach(url =>
    urls.add(url),
  );
  (Array.isArray(message?.attachments) ? message.attachments : [])
    .filter(file => file?.url && (!file.type || file.type === 'IMAGE'))
    .forEach(file => urls.add(file.url));
  if (message?.image_url) {
    urls.add(message.image_url);
  }
  return [...urls].filter((url): url is string => Boolean(url));
};

const isSystem = (message: ChatMessage) =>
  String(message?.sender || '').toLowerCase() === 'system';

/**
 * A group chat: a visit's (booking_<id>) or a team's. Messages are read live from Firebase
 * (GroupChats/<id>/messages) and sent through the API, which checks membership, stores photos
 * and stamps the server's time. Opening the chat marks it seen, which clears its unread count.
 */
export default function ChatThreadScreen({
  route,
}: RootScreenProps<'ChatThread'>) {
  const { groupId, title } = route.params;
  const user = useUser();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [photos, setPhotos] = useState<Asset[]>([]);
  const [sending, setSending] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);

  const myKey = user?.id ? `employee_${user.id}` : null;

  useEffect(() => {
    if (!groupId) {
      setLoading(false);
      return undefined;
    }
    const messagesQuery = query(
      ref(chatDatabase(), `GroupChats/${groupId}/messages`),
      limitToLast(MESSAGE_LIMIT),
    );
    const unsubscribe = onValue(
      messagesQuery,
      snapshot => {
        setMessages(toMessages(snapshot.val()));
        setLoading(false);
      },
      error => {
        logError('chat', error);
        setLoading(false);
      },
    );
    return unsubscribe;
  }, [groupId]);

  // Seen up to now, whenever a message arrives while the chat is open.
  const newestTime = messages.length
    ? timeOf(messages[messages.length - 1])
    : 0;
  useEffect(() => {
    if (!groupId || !myKey) {
      return;
    }
    set(
      ref(chatDatabase(), `GroupChats/${groupId}/last_seen/${myKey}`),
      serverTimestamp(),
    ).catch(error => logError('chat seen', error));
  }, [groupId, myKey, newestTime]);

  // Newest first, for the inverted list that starts at the bottom.
  const newestFirst = useMemo(() => [...messages].reverse(), [messages]);

  const addPhotos = async () => {
    const assets = await pickPhotos({
      title: 'Send photos',
      limit: MAX_PHOTOS - photos.length,
    });
    if (assets.length) {
      setPhotos(current => [...current, ...assets].slice(0, MAX_PHOTOS));
    }
  };

  const send = async () => {
    const text = draft.trim();
    if ((!text && !photos.length) || sending || !groupId) {
      return;
    }
    setSending(true);
    try {
      await api.upload(endpoints.groupMessages(groupId), {
        fields: text ? { message: text } : {},
        files: photos
          .map((asset, index) => toUploadFile(asset, `chat_${index}`))
          .filter(Boolean),
      });
      setDraft('');
      setPhotos([]);
    } catch (error) {
      notify.error(
        'Message not sent',
        errorMessage(error, 'Check your connection and try again.'),
      );
    } finally {
      setSending(false);
    }
  };

  const renderMessage: ListRenderItem<ChatMessage> = ({ item, index }) => {
    if (isSystem(item)) {
      return (
        <View style={styles.system}>
          <AppText variant="caption" align="center">
            {item.message}
          </AppText>
        </View>
      );
    }
    const mine = item.sender === myKey;
    const older = newestFirst[index + 1];
    // In a run of messages from one person, the name shows once, above the first.
    const showName = !mine && (!older || older.sender !== item.sender);
    // A new day starts with its date.
    const day = formatDate(timeOf(item));
    const showDay = !older || formatDate(timeOf(older)) !== day;
    const images = photosOf(item);
    return (
      <View>
        {showDay && timeOf(item) ? (
          <AppText variant="caption" align="center" style={styles.day}>
            {day}
          </AppText>
        ) : null}
        <View style={[styles.messageRow, mine ? styles.mine : styles.theirs]}>
          {showName ? (
            <AppText variant="caption" style={styles.sender}>
              {item.sender_name || 'Team member'}
            </AppText>
          ) : null}
          {images.map(url => (
            <Pressable
              key={url}
              accessibilityRole="imagebutton"
              accessibilityLabel="Open photo"
              onPress={() => setViewing(url)}
            >
              <Image source={{ uri: url }} style={styles.photo} />
            </Pressable>
          ))}
          {item.message ? (
            <View
              style={[
                styles.bubble,
                mine ? styles.bubbleMine : styles.bubbleTheirs,
              ]}
            >
              <AppText
                variant="body"
                color={mine ? colors.primaryForeground : colors.foreground}
              >
                {item.message}
              </AppText>
            </View>
          ) : null}
          <AppText variant="caption" style={styles.time}>
            {formatClock(timeOf(item))}
          </AppText>
        </View>
      </View>
    );
  };

  const canSend = (draft.trim() || photos.length) && !sending;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={styles.screen}
    >
      <Header title={title || 'Chat'} />
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        {loading ? (
          <Loader fill label="Loading messages…" />
        ) : (
          <FlatList
            inverted={messages.length > 0}
            data={newestFirst}
            keyExtractor={item => item.key}
            renderItem={renderMessage}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <EmptyState
                icon={MessagesSquare}
                title="No messages yet"
                message="Say hello to your team."
              />
            }
          />
        )}
        {photos.length ? (
          <View style={styles.pending}>
            {photos.map((asset, index) => (
              <Pressable
                key={`${asset.uri}-${index}`}
                accessibilityRole="button"
                accessibilityLabel={`Remove photo ${index + 1}`}
                onPress={() =>
                  setPhotos(current => current.filter((_, i) => i !== index))
                }
              >
                <Image
                  source={{ uri: asset.uri }}
                  style={styles.pendingPhoto}
                />
              </Pressable>
            ))}
            <AppText variant="caption" style={styles.pendingHint}>
              Tap a photo to take it off.
            </AppText>
          </View>
        ) : null}
        <View style={styles.composer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add photos"
            onPress={addPhotos}
            disabled={sending || photos.length >= MAX_PHOTOS}
            style={({ pressed }) => [styles.attach, pressed && styles.pressed]}
          >
            <Camera size={22} color={colors.foreground} />
          </Pressable>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Message"
            multiline
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send message"
            accessibilityState={{ disabled: !canSend }}
            disabled={!canSend}
            onPress={send}
            style={({ pressed }) => [
              styles.send,
              !canSend && styles.sendDisabled,
              pressed && styles.sendPressed,
            ]}
          >
            {sending ? (
              <ActivityIndicator color={colors.primaryForeground} />
            ) : (
              <SendHorizontal size={20} color={colors.primaryForeground} />
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
      <ImageViewer uri={viewing} onClose={() => setViewing(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  list: { flexGrow: 1, padding: layout.gutter, gap: space.xs },
  day: { marginVertical: space.sm },
  system: { alignSelf: 'center', maxWidth: '90%', marginVertical: space.xs },
  messageRow: { maxWidth: '82%', gap: 4, marginVertical: 2 },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  theirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  sender: { fontFamily: fonts.bold, color: colors.foreground },
  bubble: {
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.xl,
  },
  bubbleMine: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: radius.sm,
  },
  bubbleTheirs: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: radius.sm,
  },
  photo: {
    width: 200,
    height: 200,
    borderRadius: radius.xl,
    backgroundColor: colors.muted,
  },
  time: { fontSize: 11 },
  pending: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingTop: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pendingPhoto: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.muted,
  },
  pendingHint: { flexBasis: '100%' },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  attach: {
    width: 44,
    height: 44,
    borderRadius: radius.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: colors.muted },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: space.md,
    paddingTop: 12,
    paddingBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    backgroundColor: colors.card,
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.foreground,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
  sendPressed: { opacity: 0.8 },
});
