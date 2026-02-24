import {
  Body,
  Controller,
  Get,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

type LoginBody = { email?: string; password?: string };
type RefreshBody = { refreshToken?: string };

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Request() req: { user: { id: string; email: string; role: string } }) {
    return { user: req.user };
  }

  @Post('login')
  async login(@Body() body: LoginBody) {
    const { email, password } = body;
    if (!email || !password) {
      return { statusCode: 400, message: 'email and password required' };
    }
    return this.authService.login(email, password);
  }

  @Post('refresh')
  async refresh(@Body() body: RefreshBody) {
    const { refreshToken } = body;
    return this.authService.refresh(refreshToken ?? '');
  }
}
