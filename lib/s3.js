import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

let client;
function s3() {
  if (!client) {
    client = new S3Client({
      region: process.env.S3_REGION || 'us-east-2',
      endpoint: process.env.S3_ENDPOINT,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      },
      forcePathStyle: true,
      requestChecksumCalculation: 'WHEN_REQUIRED',
    });
  }
  return client;
}
const Bucket = () => process.env.S3_BUCKET || 'charts';

export async function putFile(key, body, contentType) {
  await s3().send(new PutObjectCommand({ Bucket: Bucket(), Key: key, Body: body, ContentType: contentType }));
}
export async function getFile(key) {
  return s3().send(new GetObjectCommand({ Bucket: Bucket(), Key: key }));
}
export async function deleteFile(key) {
  await s3().send(new DeleteObjectCommand({ Bucket: Bucket(), Key: key }));
}
