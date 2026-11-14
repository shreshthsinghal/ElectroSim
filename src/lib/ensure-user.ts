import { db } from "@/lib/db";

type Role = "student" | "professor" | "researcher";

/**
 * Make sure a User row exists for an id coming from the client.
 *
 * ElectroSim has no sign-in yet, so the UI sends stable ids such as
 * "default-professor". Assignments, submissions and saved sessions all have a
 * foreign key to User, so the row must exist before we write to them.
 */
export async function ensureUser(id: string, role: Role): Promise<void> {
  await db.user.upsert({
    where: { id },
    update: {},
    create: { id, email: `${id}@electrosim.local`, name: id, role },
  });
}
