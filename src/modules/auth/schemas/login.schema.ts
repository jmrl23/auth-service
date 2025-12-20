import z from 'zod';

export const login = z.object({
  username: z.string().normalize().min(1).max(32),
  password: z.string().normalize().min(1).max(255),
});
export type Login = z.infer<typeof login>;
export const loginSchema = z.toJSONSchema(login, {
  target: 'draft-7',
});
