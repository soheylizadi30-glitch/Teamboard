// Shapes of the NestJS API responses (see apps/api).

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Body of register, login and refresh. The refresh token is in an httpOnly cookie. */
export interface AuthResponse {
  user: User;
  accessToken: string;
}

/** Error body produced by NestJS exceptions and the ValidationPipe. */
export interface ApiErrorBody {
  statusCode: number;
  message: string | string[];
  error?: string;
}
