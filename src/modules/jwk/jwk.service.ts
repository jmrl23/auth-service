import { logger } from '@/common/logger';
import { KeyManagementServiceClient, protos } from '@google-cloud/kms';
import { Cache } from 'cache-manager';
import * as jose from 'jose';
import ms from 'ms';
import crypto from 'node:crypto';

type Algorithm = InstanceType<
  typeof protos.google.cloud.kms.v1.PublicKey
>['algorithm'];

const ALGORITHM: Partial<Record<Algorithm, string>> = {
  RSA_SIGN_PKCS1_2048_SHA256: 'RS256',
  RSA_SIGN_PKCS1_3072_SHA256: 'RS256',
  RSA_SIGN_PKCS1_4096_SHA256: 'RS256',
  RSA_SIGN_PKCS1_4096_SHA512: 'RS512',
  RSA_SIGN_PSS_2048_SHA256: 'PS256',
  RSA_SIGN_PSS_3072_SHA256: 'PS256',
  RSA_SIGN_PSS_4096_SHA256: 'PS256',
  RSA_SIGN_PSS_4096_SHA512: 'PS512',
  EC_SIGN_P256_SHA256: 'ES256',
  EC_SIGN_P384_SHA384: 'ES384',
};

const JOSE_TO_HASH: Record<string, string> = {
  RS256: 'sha256',
  PS256: 'sha256',
  ES256: 'sha256',
  RS512: 'sha512',
  PS512: 'sha512',
  ES384: 'sha384',
};

export class JwkService {
  constructor(
    private readonly cache: Cache,
    private readonly client: KeyManagementServiceClient,
    private readonly cryptoKeyPath: string,
  ) {}

  public async getKeys(revalidate: boolean = false): Promise<jose.JWK[]> {
    const CACHE_KEY = 'jwks';
    if (revalidate) await this.cache.del(CACHE_KEY);

    const CACHED_VALUE = await this.cache.get<jose.JWK[]>(CACHE_KEY);
    if (CACHED_VALUE) return CACHED_VALUE;

    const [versions] = await this.client.listCryptoKeyVersions({
      parent: this.cryptoKeyPath,
      filter: 'state = "ENABLED"',
    });
    const jwks = (
      await Promise.all(
        versions.map(async (version) => {
          try {
            const [publicKey] = await this.client.getPublicKey({
              name: version.name,
            });

            if (!publicKey.pem || !publicKey.algorithm || !version.name) {
              return null;
            }

            const alg = ALGORITHM[publicKey.algorithm];
            if (!alg) return null;

            const importedKey = await jose.importSPKI(publicKey.pem, alg);
            const jwk = await jose.exportJWK(importedKey);
            const kid = version.name.split('/').pop()!;
            const use = 'sig';

            return { ...jwk, kid, use, alg };
          } catch (error) {
            logger.error(error);
            return null;
          }
        }),
      )
    ).filter((jwk) => jwk !== null) satisfies jose.JWK[];

    await this.cache.set(CACHE_KEY, jwks, ms('1d'));
    return jwks;
  }

  public async verify(token: string): Promise<jose.JWTPayload> {
    const keys = await this.getKeys();
    const jwks = jose.createLocalJWKSet({ keys });
    const result = await jose.jwtVerify(token, jwks);

    return result.payload;
  }

  public async sign(payload: jose.JWTPayload): Promise<string> {
    const keys = await this.getKeys();
    const usableKeys = keys.filter((k) => k.alg && JOSE_TO_HASH[k.alg]);

    if (usableKeys.length < 1)
      throw new Error('No supported signing keys found');

    const { alg, kid } = keys
      .sort((a, b) => Number(b.kid) - Number(a.kid))
      .at(0)!;
    if (!alg) throw new Error('Key algorithm is missing');
    const hashAlg = JOSE_TO_HASH[alg];
    const header = { alg, kid, typ: 'JWT' };
    const encodedHeader = Buffer.from(JSON.stringify(header)).toString(
      'base64url',
    );
    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
      'base64url',
    );
    const signingInput = `${encodedHeader}.${encodedPayload}`;
    const digest = crypto.createHash(hashAlg!).update(signingInput).digest();
    const digestObj =
      hashAlg === 'sha512' ? { sha512: digest } : { sha256: digest };
    const versionName = `${this.cryptoKeyPath}/cryptoKeyVersions/${kid}`;
    const [signResponse] = await this.client.asymmetricSign({
      name: versionName,
      digest: digestObj,
    });

    if (!signResponse.signature) {
      throw new Error('KMS failed to return a signature');
    }
    const signature = Buffer.from(signResponse.signature).toString('base64url');

    return `${signingInput}.${signature}`;
  }
}
