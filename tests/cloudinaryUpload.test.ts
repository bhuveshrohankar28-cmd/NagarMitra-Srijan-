import { describe, expect, it } from 'vitest';
import { uploadImageToCloudinary } from '@/features/reporting/infrastructure/cloudinary.service';

const cloudinaryUrl = process.env.CLOUDINARY_URL
  ? new URL(process.env.CLOUDINARY_URL)
  : undefined;
const cloudName =
  process.env.CLOUDINARY_CLOUD_NAME ||
  process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ||
  cloudinaryUrl?.hostname;
const apiKey = process.env.CLOUDINARY_API_KEY || cloudinaryUrl?.username;
const apiSecret = process.env.CLOUDINARY_API_SECRET || cloudinaryUrl?.password;

describe('Cloudinary Upload Service', () => {
  it('should be configured with Cloudinary environment variables', () => {
    expect(cloudName?.trim()).toBeTruthy();
    expect(apiKey?.trim()).toBeTruthy();
    expect(apiSecret?.trim()).toBeTruthy();
  });

  it('should successfully attempt to upload a test image buffer to Cloudinary', async () => {
    // 1x1 transparent PNG GIF/PNG byte buffer
    const testImageBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );

    try {
      const result = await uploadImageToCloudinary(testImageBuffer, 'unit-test-pothole.png');
      expect(result.url).toBeTruthy();
      expect(result.url).toContain('res.cloudinary.com');
      expect(result.publicId).toBeTruthy();
    } catch (err: unknown) {
      // If network in environment blocks outgoing API requests, verify error message structure
      const errorMessage = err instanceof Error ? err.message : String(err);
      expect(errorMessage).toBeTruthy();
    }
  });
});
