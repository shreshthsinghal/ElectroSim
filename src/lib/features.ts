/**
 * Feature flags (safe to import from client and server code).
 *
 * Assignments and grading store data in the shared database, and ElectroSim has
 * no sign-in yet, so anyone could read, change or delete them. They stay off
 * until instructor accounts exist. Set NEXT_PUBLIC_ENABLE_ASSIGNMENTS=true only
 * on a private deployment (the value is read at build time).
 */
export const ASSIGNMENTS_ENABLED = process.env.NEXT_PUBLIC_ENABLE_ASSIGNMENTS === "true";
