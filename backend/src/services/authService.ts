import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { IUserRepository } from '../repositories/userRepository';
import { AuthPayload, PublicUser, User, UserRole } from '../types';
import {
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from '../utils/errors';
import { assertNonEmptyString, validateEmail, validatePassword } from '../utils/validators';

export interface RegisterRequest {
  name: unknown;
  email: unknown;
  password: unknown;
  role?: unknown;
  adminSecret?: unknown;
}

export interface LoginRequest {
  email: unknown;
  password: unknown;
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

export interface AuthServiceOptions {
  jwtSecret: string;
  jwtExpiresIn: string;
  adminSecret?: string;
}

export class AuthService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly options: AuthServiceOptions
  ) {}

  private toPublicUser(user: User): PublicUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };
  }

  private signToken(user: User): string {
    const payload: AuthPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };
    return jwt.sign(payload, this.options.jwtSecret, {
      expiresIn: this.options.jwtExpiresIn as SignOptions['expiresIn'],
    });
  }

  public async register(input: RegisterRequest): Promise<AuthResult> {
    const name = assertNonEmptyString(input.name, 'Name');
    const email = validateEmail(input.email);
    const password = validatePassword(input.password);

    let role: UserRole = 'user';
    if (input.role !== undefined && input.role !== 'user') {
      if (input.role !== 'admin') {
        throw new ValidationError('Role must be either "user" or "admin"');
      }
      if (!this.options.adminSecret || input.adminSecret !== this.options.adminSecret) {
        throw new ForbiddenError('Valid admin secret is required to register an admin account');
      }
      role = 'admin';
    }

    const existing = this.userRepository.findByEmail(email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = this.userRepository.create({
      name,
      email,
      passwordHash,
      role,
      createdAt: new Date().toISOString(),
    });

    return {
      token: this.signToken(user),
      user: this.toPublicUser(user),
    };
  }

  public async login(input: LoginRequest): Promise<AuthResult> {
    const email = validateEmail(input.email);
    if (typeof input.password !== 'string' || input.password.length === 0) {
      throw new ValidationError('Password is required');
    }

    const user = this.userRepository.findByEmail(email);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const isMatch = await bcrypt.compare(input.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedError('Invalid email or password');
    }

    return {
      token: this.signToken(user),
      user: this.toPublicUser(user),
    };
  }

  public verifyToken(token: string): AuthPayload {
    try {
      return jwt.verify(token, this.options.jwtSecret) as AuthPayload;
    } catch {
      throw new UnauthorizedError('Invalid or expired authentication token');
    }
  }

  public seedDefaultAdmin(name: string, email: string, password: string): void {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = this.userRepository.findByEmail(normalizedEmail);
    if (existing) {
      return;
    }
    const passwordHash = bcrypt.hashSync(password, 10);
    this.userRepository.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'admin',
      createdAt: new Date().toISOString(),
    });
  }
}
