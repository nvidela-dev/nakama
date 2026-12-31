export const authConfigured = () =>
  Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
const privatePrefixes = [
  "/jobs",
  "/finance",
  "/personal-operations",
  "/admin",
  "/artifacts",
  "/company-wiki",
  "/prospects",
  "/projects",
  "/invitations",
];
export const privateRoute = (path: string) =>
  privatePrefixes.some((prefix) => path === prefix || path.startsWith(prefix + "/"));
