import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { users } from '../data/users';
import type { User } from '../data/users';

const ACCESS_TOKEN_EXPIRY = '1h';
const REFRESH_TOKEN_EXPIRY = '7d';

export type TokenUser = { id: string; email: string; role: string };

export type TokensResponse = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
};

@Injectable()
export class AuthService {
  constructor(private readonly jwtService: JwtService) {}

  findByEmail(email: string): User | null {
    return users.find((u) => u.email === email) ?? null;
  }

  findById(id: string): User | null {
    return users.find((u) => u.id === id) ?? null;
  }

  validatePassword(user: User, plainPassword: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, user.passwordHash);
  }

  async validateUser(
    email: string,
    password: string,
  ): Promise<TokenUser | null> {
    const user = this.findByEmail(email);
    if (!user) return null;
    const ok = await this.validatePassword(user, password);
    return ok ? { id: user.id, email: user.email, role: user.role } : null;
  }

  async login(email: string, password: string): Promise<TokensResponse> {
    const user = await this.validateUser(email, password);
    if (!user) throw new UnauthorizedException('Invalid credentials');
    return this.buildTokens(user);
  }

  async refresh(refreshToken: string): Promise<TokensResponse> {
    if (!refreshToken)
      throw new UnauthorizedException('Refresh token required');
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'refresh-secret-change-me',
      }) as { sub: string };
      const user = this.findById(payload.sub);
      if (!user) throw new UnauthorizedException('User not found');
      return this.buildTokens({
        id: user.id,
        email: user.email,
        role: user.role,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  buildTokens(user: TokenUser): TokensResponse {
    const payload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_SECRET || 'access-secret-change-me',
      expiresIn: ACCESS_TOKEN_EXPIRY,
    });
    const refreshToken = this.jwtService.sign(
      { ...payload, type: 'refresh' },
      {
        secret: process.env.JWT_REFRESH_SECRET || 'refresh-secret-change-me',
        expiresIn: REFRESH_TOKEN_EXPIRY,
      },
    );
    return {
      accessToken,
      refreshToken,
      expiresIn: 900,
    };
  }
}
