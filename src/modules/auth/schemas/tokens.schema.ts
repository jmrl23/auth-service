import z from 'zod';

export const tokens = z.object({
  accessToken: z.jwt(),
  refreshToken: z.string().regex(/^refresh_[0-9a-zA-Z]{64}/),
});
export type Tokens = z.infer<typeof tokens>;
export const tokensSchema = z.toJSONSchema(tokens, { target: 'draft-7' });
