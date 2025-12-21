import { db } from '@/common/db';
import { refreshTokenTable, userTable } from '@/db/schema';
import { Session } from '@/modules/auth/schemas/session.schema';
import { JwkService } from '@/modules/jwk/jwk.service';
import bcrypt from 'bcrypt';
import { and, eq } from 'drizzle-orm';
import { Conflict, Unauthorized } from 'http-errors';
import ms from 'ms';
import randomstring from 'randomstring';

type RefreshToken = typeof refreshTokenTable.$inferInsert;
type Tokens = {
  accessToken: string;
  refreshToken: string;
};

export class AuthService {
  constructor(private readonly jwk: JwkService) {}

  async registerUser(username: string, password: string): Promise<Tokens> {
    const userExists = await this.isUserExists(username);
    if (userExists) {
      throw new Conflict('User already exists');
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    const [user] = await db
      .insert(userTable)
      .values({
        username,
        password: hashedPassword,
      })
      .returning({ id: userTable.id });
    const tokens = await this.generateTokens(user.id);
    return tokens;
  }

  async loginUser(username: string, password: string): Promise<Tokens> {
    const userExists = await this.isUserExists(username);
    if (!userExists) throw new Unauthorized('Invalid username or password');
    const [user] = await db
      .select({ id: userTable.id, password: userTable.password })
      .from(userTable)
      .where(eq(userTable.username, username));
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid)
      throw new Unauthorized('Invalid username or password');
    return this.generateTokens(user.id);
  }

  public async rotateTokens(refreshToken: string): Promise<Tokens> {
    const token = await db.query.refreshTokenTable.findFirst({
      where: eq(refreshTokenTable.token, refreshToken),
    });
    if (!token || token.revoked) throw Unauthorized('Invalid refresh token');
    const now = new Date();
    if (new Date(token.expiresAt) <= now) {
      throw Unauthorized('Invalid refresh token');
    }
    const tokens = await this.generateTokens(token.userId, refreshToken);
    return tokens;
  }

  public async isRefreshTokenValid(refreshToken: string): Promise<boolean> {
    const token = await db.query.refreshTokenTable.findFirst({
      where: eq(refreshTokenTable.token, refreshToken),
    });
    if (!token || token.revoked) return false;
    const now = new Date();
    if (new Date(token.expiresAt) <= now) return false;
    return true;
  }

  public async logout(refreshToken: string): Promise<void> {
    await db
      .update(refreshTokenTable)
      .set({ revoked: true })
      .where(eq(refreshTokenTable.token, refreshToken));
  }

  public async createSession(userId: string): Promise<Session> {
    const session: Session = {
      user: {
        id: userId,
      },
    };
    return session;
  }

  private async generateTokens(
    userId: string,
    refreshToken?: string,
  ): Promise<Tokens> {
    if (refreshToken) {
      await db
        .update(refreshTokenTable)
        .set({ revoked: true })
        .where(
          and(
            eq(refreshTokenTable.userId, userId),
            eq(refreshTokenTable.token, refreshToken),
          ),
        );
    }
    const [accessToken, refresh] = await Promise.all([
      this.createAccessToken(userId),
      this.createRefreshToken(userId),
    ]);
    return {
      accessToken,
      refreshToken: refresh.token,
    };
  }

  private async isUserExists(username: string): Promise<boolean> {
    try {
      const [user] = await db
        .select({ id: userTable.id })
        .from(userTable)
        .where(eq(userTable.username, username));
      return user?.id !== undefined;
    } catch {
      return false;
    }
  }

  private async createRefreshToken(
    userId: string,
    expiresAt?: Date,
  ): Promise<RefreshToken> {
    const token = `refresh_${randomstring.generate({
      length: 64,
      charset: ['alphanumeric'],
    })}`;
    if (!expiresAt) {
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 90);
    }
    const [refreshToken] = await db
      .insert(refreshTokenTable)
      .values({
        token,
        userId,
        expiresAt: expiresAt.toISOString(),
      })
      .returning({
        id: refreshTokenTable.id,
        createdAt: refreshTokenTable.createdAt,
        updatedAt: refreshTokenTable.updatedAt,
        token: refreshTokenTable.token,
        userId: refreshTokenTable.userId,
        revoked: refreshTokenTable.revoked,
        expiresAt: refreshTokenTable.expiresAt,
      });
    return refreshToken;
  }

  private async createAccessToken(
    userId: string,
    expirationMs: number = ms('15m'),
  ): Promise<string> {
    const session = await this.createSession(userId);
    const exp = Math.floor((Date.now() + expirationMs) / 1000);
    const accessToken = await this.jwk.sign({ ...session, exp });
    return accessToken;
  }
}
