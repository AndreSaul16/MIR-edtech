import { z } from 'zod';

export const loginSchema = z.object({
  email: z.email({ error: 'Introduce un email válido' }),
  password: z.string().min(8, { error: 'La contraseña debe tener al menos 8 caracteres' }),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    display_name: z.string().min(2, { error: 'Introduce tu nombre' }).max(80),
    email: z.email({ error: 'Introduce un email válido' }),
    password: z.string().min(8, { error: 'La contraseña debe tener al menos 8 caracteres' }),
    confirm_password: z.string().min(8, { error: 'Confirma la contraseña' }),
  })
  .refine((data) => data.password === data.confirm_password, {
    error: 'Las contraseñas no coinciden',
    path: ['confirm_password'],
  });
export type RegisterInput = z.infer<typeof registerSchema>;
