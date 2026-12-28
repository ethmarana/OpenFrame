import { z } from 'zod';
import type { Builder } from '../builder.ts';

// A part is a validated record plus a function that draws it. Parts face +z and
// stand on y = 0 around their own origin unless they say otherwise.
export type Part = {
  about: string;
  schema: z.ZodObject;
  draw: (b: Builder, p: any) => void;
};
export function part<S extends z.ZodRawShape>(
  about: string,
  shape: S,
  draw: (b: Builder, p: z.infer<z.ZodObject<S>>) => void,
) {
  return { about, schema: z.object(shape), draw } as {
    about: string;
    schema: z.ZodObject<S>;
    draw: (b: Builder, p: z.infer<z.ZodObject<S>>) => void;
  };
}
export const color = (value: string) => z.string().regex(/^#[0-9a-fA-F]{6}$/).default(value);
export const length = (value: number, low = 0.1, high = 60) => z.number().min(low).max(high).default(value);
export const count = (value: number, low = 1, high = 12) => z.int().min(low).max(high).default(value);
export const flag = (value: boolean) => z.boolean().default(value);
export const text = (value: string, longest = 40) => z.string().max(longest).default(value);
export const seq = (n: number) => Array.from({ length: n }, (_, i) => i);
export const sides = [-1, 1];
