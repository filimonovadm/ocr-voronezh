import { TypedValues, Ydb } from 'ydb-sdk';

type ITypedValue = Ydb.ITypedValue;
type Params = Record<string, ITypedValue>;

export function p(values: Record<string, string | number | boolean | null | undefined>): Params {
  const result: Params = {};
  for (const [key, value] of Object.entries(values)) {
    const paramKey = key.startsWith('$') ? key : `$${key}`;
    if (value === null || value === undefined) {
      result[paramKey] = { type: { optionalType: { item: { typeId: 1 } } }, value: { nullFlagValue: 0 } };
    } else if (typeof value === 'boolean') {
      result[paramKey] = TypedValues.bool(value);
    } else if (typeof value === 'number') {
      if (Number.isInteger(value)) {
        if (value < 0) {
          result[paramKey] = TypedValues.int64(value);
        } else {
          result[paramKey] = TypedValues.uint64(value);
        }
      } else {
        result[paramKey] = TypedValues.double(value);
      }
    } else {
      result[paramKey] = TypedValues.utf8(String(value));
    }
  }
  return result;
}

export function optStr(value: string | null | undefined): ITypedValue {
  if (value === null || value === undefined) {
    return { type: { optionalType: { item: { typeId: 4608 } } }, value: { nullFlagValue: 0 } };
  }
  return TypedValues.optional(TypedValues.utf8(value));
}

export function optUint64(value: number | null | undefined): ITypedValue {
  if (value === null || value === undefined) {
    return { type: { optionalType: { item: { typeId: 4 } } }, value: { nullFlagValue: 0 } };
  }
  return TypedValues.optional(TypedValues.uint64(value));
}

export function optUint32(value: number | null | undefined): ITypedValue {
  if (value === null || value === undefined) {
    return { type: { optionalType: { item: { typeId: 3 } } }, value: { nullFlagValue: 0 } };
  }
  return TypedValues.optional(TypedValues.uint32(value));
}

export function optBool(value: boolean | null | undefined): ITypedValue {
  if (value === null || value === undefined) {
    return { type: { optionalType: { item: { typeId: 6 } } }, value: { nullFlagValue: 0 } };
  }
  return TypedValues.optional(TypedValues.bool(value));
}

export function optJson(value: string | null | undefined): ITypedValue {
  if (value === null || value === undefined) {
    return { type: { optionalType: { item: { typeId: 4610 } } }, value: { nullFlagValue: 0 } };
  }
  return TypedValues.optional(TypedValues.json(value));
}
