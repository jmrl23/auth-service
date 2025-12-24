import { KMSService } from '@/modules/kms/kms.service';
import { GoogleCloudKMS } from '@/modules/kms/providers/google-cloud-kms';

type Provider = 'gcp';

export async function createKMSService(
  provider: Provider,
): Promise<KMSService> {
  switch (provider) {
    case 'gcp': {
      const { KeyManagementServiceClient } = await import('@google-cloud/kms');
      const { GoogleAuth } = await import('google-auth-library');
      const kmsClient = new KeyManagementServiceClient({
        auth: new GoogleAuth({
          scopes: ['https://www.googleapis.com/auth/cloudkms'],
        }),
      });
      const kmsProvider = new GoogleCloudKMS(kmsClient);

      return new KMSService(kmsProvider);
    }

    default:
      throw new Error(`Unsupported KMS provider: ${provider}`);
  }
}
