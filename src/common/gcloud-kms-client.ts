import { KeyManagementServiceClient } from '@google-cloud/kms';
import { GoogleAuth } from 'google-auth-library';

const auth = new GoogleAuth({
  scopes: ['https://www.googleapis.com/auth/cloudkms'],
});
export const gcloudKmsClient = new KeyManagementServiceClient({
  auth,
});
