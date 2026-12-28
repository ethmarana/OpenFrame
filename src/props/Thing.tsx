import { useMemo } from 'react';
import type { z } from 'zod';
import { partSchema } from '../library/schema';
import { Parts } from './Prop';

// A project-defined object assembled from primitives, standing on its base. It
// takes the same parts as a library prop, with the extra settings optional.
export function Thing({ parts }: { parts: z.input<typeof partSchema>[] }) {
  const full = useMemo(() => parts.map((p) => partSchema.parse(p)), [parts]);
  return <Parts parts={full} />;
}
