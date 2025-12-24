import { Digest, KmsProvider } from '@/modules/kms/providers/kms-provider';
import * as jose from 'jose';

export class KMSService {
  constructor(private readonly provider: KmsProvider) {}

  public getJwks(): Promise<jose.JWK[]> {
    return this.provider.getJwks();
  }

  public async sign(versionName: string, digest: Digest): Promise<string> {
    return this.provider.sign(versionName, digest);
  }

  public createDigest(
    hashAlgorithm: string,
    data: Buffer | string,
  ): Record<string, Buffer> {
    return this.provider.createDigest(hashAlgorithm, data);
  }

  public getHash(algorithm: string): string {
    return this.provider.getHash(algorithm);
  }
}
