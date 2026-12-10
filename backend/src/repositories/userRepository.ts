import { DatabaseSync } from 'node:sqlite';
import { User, UserRole } from '../types';

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
}

export interface IUserRepository {
  findByEmail(email: string): User | undefined;
  findById(id: number): User | undefined;
  create(input: CreateUserInput): User;
}

export class SqliteUserRepository implements IUserRepository {
  constructor(private readonly db: DatabaseSync) {}

  private mapRow(row: Record<string, unknown>): User {
    return {
      id: Number(row.id),
      name: String(row.name),
      email: String(row.email),
      passwordHash: String(row.password_hash),
      role: row.role as UserRole,
      createdAt: String(row.created_at),
    };
  }

  public findByEmail(email: string): User | undefined {
    const row = this.db
      .prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = ?')
      .get(email.toLowerCase());
    return row ? this.mapRow(row) : undefined;
  }

  public findById(id: number): User | undefined {
    const row = this.db
      .prepare('SELECT id, name, email, password_hash, role, created_at FROM users WHERE id = ?')
      .get(id);
    return row ? this.mapRow(row) : undefined;
  }

  public create(input: CreateUserInput): User {
    const result = this.db
      .prepare(
        'INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .run(input.name, input.email.toLowerCase(), input.passwordHash, input.role, input.createdAt);

    return {
      id: Number(result.lastInsertRowid),
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash: input.passwordHash,
      role: input.role,
      createdAt: input.createdAt,
    };
  }
}
