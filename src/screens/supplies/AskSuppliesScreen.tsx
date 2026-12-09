import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import type { Asset } from 'react-native-image-picker';
import { Camera, ChevronDown, Search } from '../../components/icons';
import { api, readItems } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  AppText,
  Button,
  ChipGroup,
  Header,
  PhotoGrid,
  Screen,
  Sheet,
  TextField,
} from '../../components';
import type { RootScreenProps } from '../../navigation/types';
import { colors, radius, space } from '../../theme';
import type { Equipment, Product, SupplyKind } from '../../types/supplies';
import { errorMessage, notify } from '../../utils/feedback';
import { pickPhotos, toUploadFile } from '../../utils/photos';

const KINDS: ReadonlyArray<{ value: SupplyKind; label: string }> = [
  { value: 'supply', label: 'Supply' },
  { value: 'equipment', label: 'Equipment' },
];

const MAX_QUANTITY = 10000;
const MAX_PHOTOS = 20;

/** An item on the office's list: a supply (Product), or equipment, which has no description. */
type ListItem = Product | (Equipment & { description?: undefined });

interface ItemPickerProps {
  kind: SupplyKind;
  visible: boolean;
  onPick: (item: ListItem) => void;
  onClose: () => void;
}

interface FormErrors {
  item?: string;
  quantity?: string;
}

// The office's list of supplies or equipment, searched as the person types.
function ItemPicker({ kind, visible, onPick, onClose }: ItemPickerProps) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<ListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) {
      return undefined;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const { data } = await api.get(
          kind === 'equipment' ? endpoints.equipment : endpoints.products,
          { search: query.trim(), limit: 50 },
        );
        if (active) {
          setItems(readItems<ListItem>(data));
          setError('');
        }
      } catch (e) {
        if (active) {
          setError(errorMessage(e, 'Could not load the office’s list.'));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [kind, query, visible]);

  return (
    <Sheet
      visible={visible}
      title={kind === 'equipment' ? 'Pick equipment' : 'Pick a supply'}
      onClose={onClose}
    >
      <TextField
        value={query}
        onChangeText={setQuery}
        placeholder="Search the office’s list"
        accessibilityLabel="Search the office’s list"
        autoCorrect={false}
        returnKeyType="search"
      />
      {loading ? <ActivityIndicator color={colors.foreground} /> : null}
      {error ? <AppText variant="small">{error}</AppText> : null}
      {!loading && !error && !items.length ? (
        <AppText variant="small">
          Nothing on the list matches. Close this and type the item’s name
          instead.
        </AppText>
      ) : null}
      <View style={styles.options}>
        {items.map(item => (
          <Pressable
            key={String(item.id)}
            accessibilityRole="button"
            accessibilityLabel={item.name}
            onPress={() => onPick(item)}
            style={({ pressed }) => [styles.option, pressed && styles.pressed]}
          >
            <AppText variant="bodyStrong">{item.name}</AppText>
            {item.description ? (
              <AppText variant="small" numberOfLines={2}>
                {item.description}
              </AppText>
            ) : null}
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

/**
 * Asks the office for supplies (used up) or equipment (kept) for a visit: an item from the
 * office's list or one typed by name, how many, an optional note and photos.
 */
export default function AskSuppliesScreen({
  navigation,
  route,
}: RootScreenProps<'AskSupplies'>) {
  const { visitId, title } = route.params;
  const [kind, setKind] = useState<SupplyKind>('supply');
  const [item, setItem] = useState<ListItem | null>(null);
  const [typed, setTyped] = useState(false);
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<Asset[]>([]);
  const [picking, setPicking] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [sending, setSending] = useState(false);

  const changeKind = (value: SupplyKind) => {
    setKind(value);
    setItem(null);
  };

  const addPhotos = async () => {
    const assets = await pickPhotos({
      title: 'Add photos',
      limit: MAX_PHOTOS - photos.length,
    });
    if (assets.length) {
      setPhotos(current => [...current, ...assets].slice(0, MAX_PHOTOS));
    }
  };

  const send = async () => {
    const next: FormErrors = {};
    const count = Number(quantity);
    if (typed) {
      if (!itemName.trim()) {
        next.item = 'Type the item’s name.';
      }
    } else if (!item) {
      next.item = 'Pick an item, or type its name.';
    }
    if (!Number.isInteger(count) || count < 1 || count > MAX_QUANTITY) {
      next.quantity = `Enter a whole number from 1 to ${MAX_QUANTITY}.`;
    }
    setErrors(next);
    if (Object.keys(next).length || sending) {
      return;
    }
    setSending(true);
    try {
      const fields = {
        kind,
        quantity: count,
        // Checked above: without a typed name, an item was picked.
        ...(typed ? { item_name: itemName.trim() } : { item_id: item?.id }),
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      const files = photos
        .map((asset, index) => toUploadFile(asset, `supply_${index}`))
        .filter(Boolean);
      await api.upload(endpoints.visitSupplyRequests(visitId), {
        fields,
        files,
      });
      notify.success('Request sent', 'The office will answer it.');
      navigation.goBack();
    } catch (e) {
      Alert.alert('Couldn’t send the request', errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen
      keyboard
      header={<Header title="Ask for supplies" />}
      footer={<Button title="Send request" onPress={send} loading={sending} />}
    >
      <View style={styles.form}>
        {title ? <AppText variant="small">For {title}</AppText> : null}
        <View style={styles.field}>
          <AppText variant="label">What kind</AppText>
          <ChipGroup
            label="What kind"
            options={KINDS}
            value={kind}
            onChange={changeKind}
          />
          <AppText variant="caption">
            Supplies are used up, such as paper or chemicals. Equipment is kept,
            such as a vacuum cleaner.
          </AppText>
        </View>

        {typed ? (
          <TextField
            label="Item name"
            value={itemName}
            onChangeText={value => {
              setItemName(value);
              setErrors(e => ({ ...e, item: undefined }));
            }}
            maxLength={200}
            error={errors.item}
            placeholder="What you need"
          />
        ) : (
          <View style={styles.field}>
            <AppText variant="label">Item</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                item ? `Item: ${item.name}. Change` : 'Pick an item'
              }
              onPress={() => setPicking(true)}
              style={({ pressed }) => [
                styles.select,
                errors.item && styles.selectError,
                pressed && styles.pressed,
              ]}
            >
              <Search size={18} color={colors.mutedForeground} />
              <AppText
                variant="bodyStrong"
                color={item ? colors.foreground : colors.placeholder}
                style={styles.flex}
              >
                {item ? item.name : 'Pick from the office’s list'}
              </AppText>
              <ChevronDown size={18} color={colors.mutedForeground} />
            </Pressable>
            {errors.item ? (
              <AppText variant="caption" color={colors.destructive}>
                {errors.item}
              </AppText>
            ) : null}
          </View>
        )}
        <Button
          title={
            typed ? 'Pick from the office’s list' : 'Not on the list? Type it'
          }
          variant="ghost"
          size="sm"
          onPress={() => {
            setTyped(value => !value);
            setErrors(e => ({ ...e, item: undefined }));
          }}
        />

        <TextField
          label="How many"
          value={quantity}
          onChangeText={value => {
            setQuantity(value.replace(/\D/g, ''));
            setErrors(e => ({ ...e, quantity: undefined }));
          }}
          keyboardType="number-pad"
          maxLength={5}
          error={errors.quantity}
        />
        <TextField
          label="Note"
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={2000}
          placeholder="Optional: what it’s for, size, brand"
        />
        <View style={styles.field}>
          <AppText variant="label">Photos (optional)</AppText>
          <PhotoGrid
            uris={photos.map(photo => photo.uri ?? '')}
            onRemove={index =>
              setPhotos(current => current.filter((_, i) => i !== index))
            }
          />
          {photos.length < MAX_PHOTOS ? (
            <Button
              title="Add photos"
              icon={Camera}
              variant="outline"
              onPress={addPhotos}
            />
          ) : null}
        </View>
      </View>

      <ItemPicker
        kind={kind}
        visible={picking}
        onClose={() => setPicking(false)}
        onPick={picked => {
          setItem(picked);
          setErrors(e => ({ ...e, item: undefined }));
          setPicking(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  field: { gap: 9 },
  flex: { flex: 1 },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 52,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  selectError: { borderColor: colors.destructive },
  pressed: { backgroundColor: colors.surface },
  options: { gap: space.xs },
  option: {
    gap: 2,
    padding: space.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
});
