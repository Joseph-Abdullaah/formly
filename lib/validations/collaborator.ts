import { z } from "zod"

export const addCollaboratorSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
})
export type AddCollaboratorInput = z.infer<typeof addCollaboratorSchema>
