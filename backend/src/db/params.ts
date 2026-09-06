import { TypedValues, Ydb } from 'ydb-sdk';

type ITypedValue = Ydb.ITypedValue;

export function optStr(value: string | null | undefined): ITypedValue {
  if (value === null || value === undefined) {
    return { type: { optionalType: { item: { typeId: 4608 } } }, value: { nullFlagValue: 0 } };
  }
  return TypedValues.optional(TypedValues.utf8(value));
}

export function optUint32(value: number | null | undefined): ITypedValue {
  if (value === null || value === undefined) {
    return { type: { optionalType: { item: { typeId: 3 } } }, value: { nullFlagValue: 0 } };
  }
  return TypedValues.optional(TypedValues.uint32(value));
}

export function optJson(value: string | null | undefined): ITypedValue {
  if (value === null || value === undefined) {
    return { type: { optionalType: { item: { typeId: 4610 } } }, value: { nullFlagValue: 0 } };
  }
  return TypedValues.optional(TypedValues.json(value));
}
