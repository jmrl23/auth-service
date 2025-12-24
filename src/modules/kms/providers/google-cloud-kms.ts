import { Digest, KmsProvider } from '@/modules/kms/providers/kms-provider';
import { KeyManagementServiceClient, protos } from '@google-cloud/kms';
import * as jose from 'jose';
import crypto from 'node:crypto';

type KmsAlgorithm = InstanceType<
  typeof protos.google.cloud.kms.v1.PublicKey
>['algorithm'];

export const ALGO_MAP: Partial<Record<KmsAlgorithm, string>> = {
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

type HashMapKey = NonNullable<(typeof ALGO_MAP)[KmsAlgorithm]>;

export const HASH_MAP: Record<HashMapKey, string> = {
  RS256: 'sha256',
  PS256: 'sha256',
  ES256: 'sha256',
  RS512: 'sha512',
  PS512: 'sha512',
  ES384: 'sha384',
};

const CRYPTO_KEY_PATH = process.env.CRYPTO_KEY_PATH || '';

export class GoogleCloudKMS implements KmsProvider {
  constructor(private readonly client: KeyManagementServiceClient) {}
  async sign(versionName: string, digest: Digest): Promise<string> {
    const [response] = await this.client.asymmetricSign({
      name: versionName,
      digest,
    });
    if (!response.signature || typeof response.signature === 'number')
      throw new Error('Failed to sign');
    return Buffer.from(response.signature).toString('base64');
  }

  public async getJwks(): Promise<jose.JWK[]> {
    const versions = await this.getKeyVersions(
      CRYPTO_KEY_PATH ?? '',
      'state = "ENABLED"',
    );

    const jwks = (
      await Promise.all(
        versions.map(async (version) => {
          try {
            if (!version.name) return null;
            const publicKey = await this.getPublicKey(version.name);
            const valid =
              typeof publicKey.pem === 'string' &&
              typeof publicKey.algorithm === 'string' &&
              publicKey.algorithm.includes('_SIGN_');
            if (!valid || !publicKey.algorithm) return null;
            const alg = this.getAlgorithm(publicKey.algorithm);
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
    return jwks;
  }

  public createDigest(
    hashAlgorithm: string,
    data: Buffer | string,
  ): Record<string, Buffer> {
    return {
      [hashAlgorithm]: crypto.createHash(hashAlgorithm).update(data).digest(),
    };
  }

  public getHash(algorithm: string): string {
    return HASH_MAP[algorithm];
  }

  private getAlgorithm(algorithm: KmsAlgorithm): string {
    const algo = ALGO_MAP[algorithm];
    if (!algo) throw new Error('Unsupported algorithm');
    return algo;
  }

  private async getKeyVersions(cryptoKeyPath: string, filter?: string) {
    const [versions] = await this.client.listCryptoKeyVersions({
      parent: cryptoKeyPath,
      filter,
    });
    return versions;
  }

  private async getPublicKey(versionName?: string | null) {
    const [publicKey] = await this.client.getPublicKey({ name: versionName });
    return publicKey;
  }
}
