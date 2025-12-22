import { db } from '@/common/db';
import { refreshTokenTable, userTable } from '@/db/schema';
import { Session } from '@/modules/auth/schemas/session.schema';
import { JwkService } from '@/modules/jwk/jwk.service';
import bcrypt from 'bcrypt';
import { and, eq, inArray } from 'drizzle-orm';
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
    if (userExists) throw new Conflict('User already exists');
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
      .where(eq(userTable.username, username))
      .$withCache({
        config: { ex: 15 },
      });
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid)
      throw new Unauthorized('Invalid username or password');
    return this.generateTokens(user.id);
  }

  public async rotateTokens(refreshToken: string): Promise<Tokens> {
    const [token] = await db
      .select({
        id: refreshTokenTable.id,
        userId: refreshTokenTable.userId,
        parentRefreshTokenId: refreshTokenTable.parentRefreshTokenId,
      })
      .from(refreshTokenTable)
      .where(eq(refreshTokenTable.token, refreshToken))
      .$withCache({
        config: {
          ex: 60,
        },
      });

    const valid = await this.isRefreshTokenValid(refreshToken);

    if (!token || !valid) throw new Unauthorized('Unauthorized');
    const tokens = await this.generateTokens(token.userId, refreshToken);
    return tokens;
  }

  public async isRefreshTokenValid(refreshToken: string): Promise<boolean> {
    const [token] = await db
      .select({
        id: refreshTokenTable.id,
        userId: refreshTokenTable.userId,
        parentRefreshTokenId: refreshTokenTable.parentRefreshTokenId,
        revoked: refreshTokenTable.revoked,
        expiresAt: refreshTokenTable.expiresAt,
      })
      .from(refreshTokenTable)
      .where(eq(refreshTokenTable.token, refreshToken))
      .$withCache({
        config: {
          ex: 60,
        },
      });

    if (!token) return false;

    let valid = true;

    if (token.revoked) valid = false;

    const now = new Date();
    if (token && new Date(token.expiresAt) <= now) valid = false;

    if (!valid) {
      const invalidTokenIds = [];
      let pointer = token.parentRefreshTokenId;

      while (true) {
        if (!pointer) break;
        const [currentToken] = await db
          .select({
            id: refreshTokenTable.id,
            parentRefreshTokenId: refreshTokenTable.parentRefreshTokenId,
          })
          .from(refreshTokenTable)
          .where(
            and(
              eq(refreshTokenTable.id, pointer),
              eq(refreshTokenTable.revoked, false),
            ),
          )
          .$withCache({
            config: {
              ex: 15,
            },
          });
        if (!currentToken || !currentToken.parentRefreshTokenId) break;
        invalidTokenIds.push(currentToken.id);
        pointer = currentToken.parentRefreshTokenId;
        if (!pointer) break;
      }

      while (true) {
        if (!pointer) pointer = token.id;
        const [currentToken] = await db
          .select({
            id: refreshTokenTable.id,
            parentRefreshTokenId: refreshTokenTable.parentRefreshTokenId,
          })
          .from(refreshTokenTable)
          .where(
            and(
              eq(refreshTokenTable.parentRefreshTokenId, pointer),
              eq(refreshTokenTable.revoked, false),
            ),
          )
          .$withCache({
            config: {
              ex: 15,
            },
          });
        if (!currentToken || !currentToken?.parentRefreshTokenId) break;
        invalidTokenIds.push(currentToken.id);
        pointer = currentToken.id;
        if (!pointer) break;
      }

      await db
        .update(refreshTokenTable)
        .set({ revoked: true })
        .where(inArray(refreshTokenTable.id, invalidTokenIds));
    }

    return valid;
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
    let parentId!: string;
    if (refreshToken) {
      const [token] = await db
        .update(refreshTokenTable)
        .set({ revoked: true })
        .where(
          and(
            eq(refreshTokenTable.userId, userId),
            eq(refreshTokenTable.token, refreshToken),
          ),
        )
        .returning({
          id: refreshTokenTable.id,
        });
      parentId = token.id;
    }
    const [accessToken, refresh] = await Promise.all([
      this.createAccessToken(userId),
      this.createRefreshToken(userId, parentId),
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
        .where(eq(userTable.username, username))
        .$withCache({
          config: { ex: 15 },
        });
      return user?.id !== undefined;
    } catch {
      return false;
    }
  }

  private async createRefreshToken(
    userId: string,
    refreshTokenId?: string,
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
        parentRefreshTokenId: refreshTokenId,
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
