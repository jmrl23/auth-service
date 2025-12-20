import z from 'zod';

export const register = z.object({
  username: z.string().normalize().min(1).max(32),
  password: z.string().normalize().min(1).max(255),
});
export type Register = z.infer<typeof register>;
export const registerSchema = z.toJSONSchema(register, {
  target: 'draft-7',
});
