import AWS from "aws-sdk";
import { v4 as uuidv4 } from "uuid";

const YANDEX_ENDPOINT = process.env.YANDEX_STORAGE_ENDPOINT || "https://storage.yandexcloud.net";
const YANDEX_BUCKET = process.env.YANDEX_BUCKET_AUDIO || process.env.YANDEX_BUCKET || "salesai-vision-audio";
const YANDEX_URL_PREFIX = `${YANDEX_ENDPOINT}/${YANDEX_BUCKET}/`;

const yandexS3 = new AWS.S3({
  endpoint: YANDEX_ENDPOINT,
  accessKeyId: process.env.YANDEX_STORAGE_KEY_ID,
  secretAccessKey: process.env.YANDEX_STORAGE_SECRET,
  region: "ru-central1",
  s3ForcePathStyle: true,
  signatureVersion: "v4",
});

const AUDIO_KEY_PREFIX = "audio/";

export const uploadFile = async (
  buffer: Buffer,
  companyId: string,
  mimeType: string,
  extension = "mp3"
): Promise<{ url: string; key: string }> => {
  try {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const key = `${AUDIO_KEY_PREFIX}${companyId}/${year}/${month}/${uuidv4()}.${extension}`;

    await yandexS3
      .putObject({
        Bucket: YANDEX_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      })
      .promise();

    const url = `${YANDEX_URL_PREFIX}${key}`;
    return { url, key };
  } catch (err) {
    console.error("Yandex S3 upload error:", err);
    throw new Error("Faylni yuklashda xatolik yuz berdi");
  }
};

export const getFileBuffer = async (key: string): Promise<Buffer> => {
  try {
    const result = await yandexS3
      .getObject({ Bucket: YANDEX_BUCKET, Key: key })
      .promise();
    return result.Body as Buffer;
  } catch (err) {
    console.error("Yandex S3 download error:", err);
    throw new Error("Faylni yuklashda xatolik yuz berdi");
  }
};

// Object metadata — Range stream uchun jami size'ni olamiz
export const headFileSize = async (key: string): Promise<number> => {
  const result = await yandexS3
    .headObject({ Bucket: YANDEX_BUCKET, Key: key })
    .promise();
  return Number(result.ContentLength || 0);
};

// Range bilan stream — butun faylni xotiraga olmaydi, S3'dan to'g'ridan-to'g'ri uzatadi
export const getFileStream = (key: string, range?: string) => {
  const params: AWS.S3.GetObjectRequest = {
    Bucket: YANDEX_BUCKET,
    Key: key,
  };
  if (range) params.Range = range;
  const req = yandexS3.getObject(params);
  return req.createReadStream();
};

export const deleteFile = async (key: string): Promise<void> => {
  try {
    await yandexS3.deleteObject({ Bucket: YANDEX_BUCKET, Key: key }).promise();
  } catch (err) {
    console.error("Yandex S3 delete error:", err);
    throw new Error("Faylni o'chirishda xatolik yuz berdi");
  }
};

export const getKeyFromUrl = (url: string): string => {
  if (url.startsWith(YANDEX_URL_PREFIX)) return url.slice(YANDEX_URL_PREFIX.length);
  return url;
};
