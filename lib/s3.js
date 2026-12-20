import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

let client;
function s3() {
  if (!client) {
    client = new S3Client({
      region: process.env.AWS_REGION,
      endpoint: process.env.AWS_ENDPOINT_URL_S3,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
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
