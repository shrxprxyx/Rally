import { z } from 'zod';
import { nameSchema, roleSchema } from './profile.schema';

// What a person types on the sign-in, register and profile-setup screens, checked before anything is sent.
// Supabase checks the credentials themselves. These rules only catch what can be caught on the phone, and their
// messages are written to be shown as they are, under the field.

export const emailSchema = z.string().trim().pipe(z.email('Enter a valid email address'));

// 8 is the app's own minimum, a little above what Supabase accepts. 72 is the longest password bcrypt reads.
export const passwordSchema = z.string().min(8, 'Use at least 8 characters').max(72, 'Use at most 72 characters');

// Signing in does not check the length, so an account made under older rules can still sign in.
export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password') });

export const registerSchema = z.object({ email: emailSchema, password: passwordSchema, role: roleSchema });

export const profileSetupSchema = z.object({ role: roleSchema, name: nameSchema });

export type SignInInput = z.infer<typeof signInSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ProfileSetupInput = z.infer<typeof profileSetupSchema>;
