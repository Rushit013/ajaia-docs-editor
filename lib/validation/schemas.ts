import { z } from "zod"

export const emailSchema = z
  .string()
  .trim()
  .max(320)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address.")

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72)

export const displayNameSchema = z.string().trim().min(1, "Enter your name.").max(80)

export const titleSchema = z.string().trim().min(1, "Enter a title.").max(200)

export const documentIdSchema = z.string().uuid()

export const permissionSchema = z.enum(["viewer", "commenter", "editor"])

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
})

export const signUpSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
})

export const renameSchema = z.object({
  documentId: documentIdSchema,
  title: titleSchema,
})

export const saveSchema = z.object({
  documentId: documentIdSchema,
  title: titleSchema,
  content: z.unknown(),
  baseVersion: z.number().int().positive(),
})

export const shareSchema = z.object({
  documentId: documentIdSchema,
  email: emailSchema,
  permission: permissionSchema,
})

export const shareUpdateSchema = z.object({
  documentId: documentIdSchema,
  sharedWithUserId: documentIdSchema,
  permission: permissionSchema,
})

export const revokeSchema = z.object({
  documentId: documentIdSchema,
  sharedWithUserId: documentIdSchema,
})
