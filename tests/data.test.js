import { expect, test } from 'vitest';
import {
  readPath,
  writePath,
  withValue,
  withValues,
} from '../src/data/path.js';
import { mergeOptions, normalizeOptions } from '../src/core/options.js';
import {
  cloneRow,
  mergeRowChanges,
  RowConflictError,
  sameRowValue,
} from '../src/data/row-data.js';
import { equalFieldValues } from '../src/data/field-values.js';
import { normalizeError } from '../src/data/errors.js';

test('preserves scalar and opaque branches when a nested write is invalid', () => {
  for (const value of [
    0,
    false,
    '',
    'value',
    1,
    new Date(),
    new Map(),
    /value/,
  ]) {
    const row = { profile: value };
    expect(() => writePath(row, 'profile.name', 'Ann')).toThrow(
      'Cannot write through a non-object field: profile.name'
    );
    expect(() => withValue(row, 'profile.name', 'Ann')).toThrow(TypeError);
    expect(row.profile).toBe(value);
  }
});

test('keeps scalar response errors intact and flattens field message lists', () => {
  const language = { message: 'Request failed' };
  for (const errors of [
    'Invalid request',
    42,
    ['First', 'Second'],
    { name: ['First', 'Second'] },
  ]) {
    const result = normalizeError({ responseJSON: { errors } }, language);
    expect(result.message).toBe(
      typeof errors === 'object' ? 'First\nSecond' : String(errors)
    );
  }
});

test('copies unrelated metadata safely while preserving protected path validation', () => {
  const row = JSON.parse(
    '{"name":"Alice","constructor":"Maker","__proto__":{"custom":true}}'
  );
  const copy = cloneRow(row);
  const edited = withValue(copy, 'name', 'Ann');
  expect(Object.getPrototypeOf(edited)).toBe(Object.prototype);
  expect(Object.prototype.custom).toBeUndefined();
  expect(edited.constructor).toBe('Maker');
  expect(Object.hasOwn(edited, '__proto__')).toBe(true);
  expect(edited.__proto__).toEqual({ custom: true });
  expect(row.name).toBe('Alice');
  expect(() => withValue(row, '__proto__.custom', false)).toThrow();
});

test('compares unique values according to field type without treating blanks as zero', () => {
  expect(equalFieldValues('', 0, 'number')).toBe(false);
  expect(equalFieldValues('01', 1, 'text')).toBe(false);
  expect(equalFieldValues('01', 1, 'number')).toBe(true);
  expect(equalFieldValues('1', 1, 'select')).toBe(true);
  expect(equalFieldValues(['a', 'b'], ['b', 'c'], 'select')).toBe(true);
  expect(equalFieldValues(null, null, 'text')).toBe(false);
});

test('updates nested objects and numeric array sources immutably', () => {
  const original = {
    user: { name: 'Alice', email: 'a@example.com' },
    other: {},
  };
  const candidate = withValue(original, 'user.name', 'Ann');
  expect(original.user.name).toBe('Alice');
  expect(candidate.user.email).toBe('a@example.com');
  expect(candidate.other).toBe(original.other);
  expect(withValue(['a', 'b'], 0, 'c')).toEqual(['c', 'b']);
  expect(readPath(['a'], 0)).toBe('a');
  for (const path of ['__proto__.x', 'user.constructor.x', 'prototype.x']) {
    expect(() => readPath(original, path)).toThrow();
    expect(() => writePath({}, path, 1)).toThrow();
    expect(() => withValue(original, path, 1)).toThrow();
  }
});

test('keeps named metadata and sparse slots when editing array rows', () => {
  const row = ['Alice', , 42];
  row.DT_RowId = 'record-7';
  row.details = { version: 1, label: 'First' };
  const result = withValues(row, [
    [0, 'Ann'],
    ['details.version', 2],
  ]);
  expect(result.DT_RowId).toBe('record-7');
  expect(1 in result).toBe(false);
  expect(result.details).toEqual({ version: 2, label: 'First' });
  expect(row.details.version).toBe(1);
});

test('combines nested updates while preserving untouched row branches', () => {
  const attachment = new File(['note'], 'note.txt');
  const original = {
    profile: { name: 'Alice', email: 'old@example.com', attachment },
    choices: [{ label: 'First', enabled: false }, { label: 'Second' }],
  };
  const candidate = withValues(original, [
    ['profile.name', 'Ann'],
    ['profile.email', 'ann@example.com'],
    ['choices.0.label', 'Updated'],
    ['choices.0.enabled', true],
  ]);
  expect(candidate.profile).toEqual({
    name: 'Ann',
    email: 'ann@example.com',
    attachment,
  });
  expect(candidate.profile.attachment).toBe(attachment);
  expect(candidate.choices[0]).toEqual({ label: 'Updated', enabled: true });
  expect(candidate.choices[1]).toBe(original.choices[1]);
  expect(original.profile.name).toBe('Alice');
  expect(original.choices[0].enabled).toBe(false);
});

test('merges configuration in precedence order without losing falsy values or functions', () => {
  const callback = () => {};
  const date = new Date();
  const list = ['b'];
  const result = mergeOptions(
    { list: ['a', 'c'] },
    { callback, date, list, zero: 0, empty: '', enabled: false }
  );
  expect(result.callback).toBe(callback);
  expect(result.date).toBe(date);
  expect(result.list).toEqual(['b']);
  expect(result.list).not.toBe(list);
  expect(result.zero).toBe(0);
  expect(result.empty).toBe('');
  expect(result.enabled).toBe(false);
  expect(() => mergeOptions(JSON.parse('{"__proto__": {"x": 1}}'))).toThrow();
  expect(
    normalizeOptions(
      { debug: true },
      { debug: true, altEditor: { debug: false, inlineEdit: true } }
    ).debug
  ).toBe(false);
  expect(
    normalizeOptions({}, { altEditor: { inlineEdit: true } }).inlineEdit.enabled
  ).toBe(true);
});

test('preserves shared and cyclic data while creating missing nested paths', () => {
  const date = new Date('2026-09-15T00:00:00Z');
  const file = new File(['data'], 'data.txt');
  const row = { date, file, children: [] };
  row.self = row;
  row.children.push(row);
  const copy = cloneRow(row);
  expect(copy).not.toBe(row);
  expect(copy.self).toBe(copy);
  expect(copy.children[0]).toBe(copy);
  expect(copy.date).not.toBe(date);
  expect(copy.date.getTime()).toBe(date.getTime());
  expect(copy.file).toBe(file);
  const source = { profile: null };
  expect(withValue(source, 'profile.address.city', 'Tokyo')).toEqual({
    profile: { address: { city: 'Tokyo' } },
  });
  expect(source.profile).toBeNull();
  const target = {};
  writePath(target, 'items.0.name', 'First');
  expect(target).toEqual({ items: [{ name: 'First' }] });
  expect(withValue({}, 'items.0.name', 'First')).toEqual(target);
  expect(readPath(source, 'profile.address.city')).toBeUndefined();
  expect(() => writePath({}, 'profile..name', 'Invalid')).toThrow();
});

test('merges nested changes, removals and sparse array rows without mutating any input', () => {
  const base = [{ name: 'A', city: 'Paris', old: true }, , new Date(100)];
  const edited = cloneRow(base);
  edited[0].name = 'B';
  delete edited[0].old;
  const current = cloneRow(base);
  current[0].city = 'Rome';
  current.source = 'refresh';
  const merged = mergeRowChanges(base, edited, current, 'Conflict');
  expect(merged[0]).toEqual({ name: 'B', city: 'Rome' });
  expect(1 in merged).toBe(false);
  expect(merged.source).toBe('refresh');
  expect(merged[2]).toEqual(new Date(100));
  expect(current[0].name).toBe('A');
  expect(edited[0].city).toBe('Paris');
  expect(() =>
    mergeRowChanges(
      { roles: ['a', 'b'] },
      { roles: ['c', 'b'] },
      { roles: ['a', 'd'] },
      'Conflict'
    )
  ).toThrow(RowConflictError);
  const circular = {};
  circular.self = circular;
  expect(sameRowValue(circular, cloneRow(circular))).toBe(true);
});
