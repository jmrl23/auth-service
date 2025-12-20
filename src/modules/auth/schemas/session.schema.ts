import z from 'zod';

export const session = z.object({
  user: z.object({ id: z.uuid() }).optional(),
});
export type Session = z.infer<typeof session>;
export const sessionSchema = z.toJSONSchema(session, { target: 'draft-7' });
