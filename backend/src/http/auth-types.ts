export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "customer" | "admin";
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}
