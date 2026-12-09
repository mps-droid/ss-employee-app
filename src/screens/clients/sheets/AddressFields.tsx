import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api, readItems } from '../../../api/client';
import { endpoints } from '../../../api/endpoints';
import {
  AppText,
  ChipGroup,
  PickerField,
  TextField,
} from '../../../components';
import { colors, space } from '../../../theme';
import type { Place, PlaceWithCode } from '../../../types/common';

// The server's postal code rules: a US ZIP code, or a Canadian postal code with at most a
// space in the middle (a hyphen is refused).
const US_ZIP = /^\d{5}(-\d{4})?$/;
const CA_POSTAL =
  /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d$/;

/** A new address as the form holds it; the places are chosen by id, with their names. */
export interface AddressValues {
  label: string;
  address: string;
  address_line_2: string;
  country_id: number | null;
  country_code: string;
  state_id: number | null;
  state_name: string;
  city_id: number | null;
  city_name: string;
  postal_code: string;
  access_notes: string;
}

export const blankAddress = (): AddressValues => ({
  label: '',
  address: '',
  address_line_2: '',
  country_id: null,
  country_code: 'US',
  state_id: null,
  state_name: '',
  city_id: null,
  city_name: '',
  postal_code: '',
  access_notes: '',
});

/** Whether a street was typed, which makes the rest of the address needed. */
export const hasAddress = (value: AddressValues | null | undefined) =>
  !!value?.address?.trim();

/** What's wrong with an address, field by field. `optional` lets it stay empty. */
export const addressProblems = (
  value: AddressValues,
  { optional = false }: { optional?: boolean } = {},
) => {
  const found: Record<string, string> = {};
  if (optional && !hasAddress(value)) {
    return found;
  }
  if (!value.address.trim()) {
    found.address = 'Enter the street address.';
  }
  if (!value.country_id) {
    found.country_id = 'Choose the country.';
  }
  if (!value.state_id) {
    found.state_id =
      value.country_code === 'CA'
        ? 'Choose the province.'
        : 'Choose the state.';
  }
  if (!value.city_id) {
    found.city_id = 'Choose the city.';
  }
  const postal = value.postal_code.trim().toUpperCase();
  if (!postal) {
    found.postal_code = 'Enter the ZIP or postal code.';
  } else if (
    value.country_code === 'CA' ? !CA_POSTAL.test(postal) : !US_ZIP.test(postal)
  ) {
    found.postal_code =
      value.country_code === 'CA'
        ? 'A postal code like M5V 2T6.'
        : 'A ZIP code like 33602 or 33602-1234.';
  }
  return found;
};

/** An address as the server takes it inside a sheet (it becomes one of the client's). */
export const addressBody = (value: AddressValues) => ({
  label: value.label.trim() || null,
  address: value.address.trim(),
  address_line_2: value.address_line_2.trim() || null,
  country_id: value.country_id,
  state_id: value.state_id,
  city_id: value.city_id,
  postal_code: value.postal_code.trim().toUpperCase(),
  access_notes: value.access_notes.trim() || null,
});

interface AddressFieldsProps {
  value: AddressValues;
  onChange: (next: AddressValues) => void;
  errors?: Record<string, string>;
}

/**
 * A new service address: street, suite, country, state, city and ZIP, with the crew's access
 * notes. States load for the chosen country; cities are searched as the name is typed.
 */
export default function AddressFields({
  value,
  onChange,
  errors = {},
}: AddressFieldsProps) {
  const [countries, setCountries] = useState<PlaceWithCode[]>([]);
  const [states, setStates] = useState<PlaceWithCode[]>([]);
  const [cities, setCities] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(0);
  const set = <K extends keyof AddressValues>(
    field: K,
    next: AddressValues[K],
  ) => onChange({ ...value, [field]: next });

  // The United States and Canada; the United States first, and chosen to start.
  useEffect(() => {
    api
      .get(endpoints.countries, { limit: 50 })
      .then(({ data }) => {
        const list = readItems<PlaceWithCode>(data).sort((a, b) =>
          a.code === 'US' ? -1 : b.code === 'US' ? 1 : 0,
        );
        setCountries(list);
        const us = list.find(country => country.code === 'US');
        if (us && !value.country_id) {
          onChange({ ...value, country_id: us.id, country_code: 'US' });
        }
      })
      .catch(() => setCountries([]));
    // The country list loads once, when the fields first show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!value.country_id) {
      setStates([]);
      return;
    }
    api
      .get(endpoints.states, { country_id: value.country_id, limit: 100 })
      .then(({ data }) => setStates(readItems<PlaceWithCode>(data)))
      .catch(() => setStates([]));
  }, [value.country_id]);

  const searchCities = useCallback(
    (text: string) => {
      clearTimeout(timer.current);
      if (!value.state_id) {
        setCities([]);
        return;
      }
      setSearching(true);
      timer.current = setTimeout(async () => {
        const id = ++latest.current;
        try {
          const { data } = await api.get(endpoints.cities, {
            state_id: value.state_id,
            search: text.trim(),
            limit: 50,
          });
          if (id === latest.current) {
            setCities(readItems<Place>(data));
          }
        } catch {
          if (id === latest.current) {
            setCities([]);
          }
        } finally {
          if (id === latest.current) {
            setSearching(false);
          }
        }
      }, 300);
    },
    [value.state_id],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  const canada = value.country_code === 'CA';

  return (
    <View style={styles.stack}>
      <TextField
        label="Label"
        value={value.label}
        onChangeText={text => set('label', text)}
        placeholder="Such as Main office or Warehouse"
        maxLength={60}
      />
      <TextField
        label="Street address"
        value={value.address}
        onChangeText={text => set('address', text)}
        placeholder="1 Main St"
        maxLength={255}
        error={errors.address}
      />
      <TextField
        label="Suite or unit"
        value={value.address_line_2}
        onChangeText={text => set('address_line_2', text)}
        placeholder="Suite 4"
        maxLength={150}
      />
      {countries.length > 1 ? (
        <ChipGroup
          title="Country"
          options={countries.map(country => ({
            value: country.id,
            label: country.name,
          }))}
          value={value.country_id}
          onChange={id =>
            onChange({
              ...value,
              country_id: id,
              country_code:
                countries.find(country => country.id === id)?.code || 'US',
              state_id: null,
              state_name: '',
              city_id: null,
              city_name: '',
            })
          }
        />
      ) : null}
      {errors.country_id ? (
        <AppText variant="small" color={colors.destructive}>
          {errors.country_id}
        </AppText>
      ) : null}
      <PickerField
        label={canada ? 'Province' : 'State'}
        options={states.map(state => ({
          value: state.id,
          label: `${state.name} (${state.code})`,
        }))}
        value={value.state_id}
        valueLabel={value.state_name}
        onChange={id => {
          const state = states.find(s => s.id === id);
          onChange({
            ...value,
            state_id: id,
            state_name: state ? `${state.name} (${state.code})` : '',
            city_id: null,
            city_name: '',
          });
        }}
        searchable
        disabled={!value.country_id}
        placeholder={value.country_id ? 'Choose' : 'Choose the country first'}
        error={errors.state_id}
      />
      <PickerField
        label="City"
        options={cities.map(city => ({ value: city.id, label: city.name }))}
        value={value.city_id}
        valueLabel={value.city_name}
        onChange={id => {
          const city = cities.find(c => c.id === id);
          onChange({ ...value, city_id: id, city_name: city?.name || '' });
        }}
        onSearch={searchCities}
        searching={searching}
        disabled={!value.state_id}
        placeholder={
          value.state_id ? 'Type to search' : 'Choose the state first'
        }
        emptyText="No city found."
        error={errors.city_id}
      />
      <TextField
        label={canada ? 'Postal code' : 'ZIP code'}
        value={value.postal_code}
        onChangeText={text => set('postal_code', text)}
        autoCapitalize="characters"
        keyboardType={canada ? 'default' : 'numbers-and-punctuation'}
        maxLength={10}
        error={errors.postal_code}
      />
      <TextField
        label="Access notes"
        value={value.access_notes}
        onChangeText={text => set('access_notes', text)}
        placeholder="Gate codes, parking, who to ask for"
        multiline
        maxLength={1000}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
});
