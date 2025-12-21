import { KeyManagementServiceClient, protos } from '@google-cloud/kms';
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

type Digest = {
  sha256?: Buffer;
  sha512?: Buffer;
};

export class KmsService {
  constructor(private readonly client: KeyManagementServiceClient) {}

  public async getPublicKey(versionName?: string | null) {
    const [publicKey] = await this.client.getPublicKey({ name: versionName });
    return publicKey;
  }

  public async sign(versionName: string, digest: Digest) {
    const [response] = await this.client.asymmetricSign({
      name: versionName,
      digest,
    });
    if (!response.signature || typeof response.signature === 'number')
      throw new Error('Failed to sign');
    return Buffer.from(response.signature).toString('base64');
  }

  public async getKeyVersions(cryptoKeyPath: string, filter?: string) {
    const [versions] = await this.client.listCryptoKeyVersions({
      parent: cryptoKeyPath,
      filter,
    });
    return versions;
  }

  public createDigest(hashAlgorithm: string, data: Buffer | string) {
    return {
      [hashAlgorithm]: crypto.createHash(hashAlgorithm).update(data).digest(),
    };
  }

  public getHash(algorithm: string): string {
    return HASH_MAP[algorithm];
  }

  public getAlgorithm(algorithm: KmsAlgorithm): string {
    const algo = ALGO_MAP[algorithm];
    if (!algo) throw new Error('Unsupported algorithm');
    return algo;
  }
}
