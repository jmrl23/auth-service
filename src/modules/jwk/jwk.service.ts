import { CRYPTO_KEY_PATH } from '@/common/env';
import { KmsService } from '@/modules/kms/kms.service';
import { Cache } from 'cache-manager';
import * as jose from 'jose';
import ms from 'ms';

export class JwkService {
  constructor(
    private readonly cache: Cache,
    private readonly kms: KmsService,
  ) {}

  public async getKeys(revalidate: boolean = false): Promise<jose.JWK[]> {
    const CACHE_KEY = 'jwks';
    if (revalidate) await this.cache.del(CACHE_KEY);

    const CACHED_VALUE = await this.cache.get<jose.JWK[]>(CACHE_KEY);
    if (CACHED_VALUE) return CACHED_VALUE;

    const versions = await this.kms.getKeyVersions(
      CRYPTO_KEY_PATH,
      'state = "ENABLED"',
    );

    const jwks = (
      await Promise.all(
        versions.map(async (version) => {
          try {
            if (!version.name) return null;
            const publicKey = await this.kms.getPublicKey(version.name);
            const valid =
              typeof publicKey.pem === 'string' &&
              typeof publicKey.algorithm === 'string' &&
              publicKey.algorithm.includes('_SIGN_');
            if (!valid || !publicKey.algorithm) return null;
            const alg = this.kms.getAlgorithm(publicKey.algorithm);
            if (!alg) return null;
            const importedKey = await jose.importSPKI(publicKey.pem!, alg);
            const jwk = await jose.exportJWK(importedKey);
            const kid = version.name.split('/').pop()!;
            const use = 'sig';
            return { ...jwk, kid, use, alg };
          } catch {
            return null;
          }
        }),
      )
    ).filter((jwk) => jwk !== null);

    await this.cache.set(CACHE_KEY, jwks, ms('1d'));

    return jwks;
  }

  public async sign(payload: jose.JWTPayload): Promise<string> {
    const keys = await this.getKeys();
    const usableKeys = keys.filter(
      (key) => key.alg && this.kms.getHash(key.alg),
    );

    if (usableKeys.length < 1) {
      throw new Error('No supported signing keys found');
    }

    const { alg, kid } = keys
      .sort((a, b) => Number(b.kid) - Number(a.kid))
      .at(0)!;
    if (!alg) throw new Error('Key algorithm is missing');

    const hash = this.kms.getHash(alg);
    const header = { alg, kid, typ: 'JWT' };
    const encodedHeader = Buffer.from(JSON.stringify(header)).toString(
      'base64url',
    );
    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
      'base64url',
    );
    const signingInput = `${encodedHeader}.${encodedPayload}`;
    const digest = this.kms.createDigest(hash, signingInput);
    const versionName = `${CRYPTO_KEY_PATH}/cryptoKeyVersions/${kid}`;
    const signature = await this.kms.sign(versionName, digest);

    return `${signingInput}.${signature}`;
  }

  public async verify(token: string): Promise<jose.JWTPayload> {
    const keys = await this.getKeys();
    const secret = jose.createLocalJWKSet({ keys });
    const result = await jose.jwtVerify(token, secret);
    return result.payload;
  }
}
