import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { getFirebaseStorage } from '@/lib/firebase/client';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export async function uploadRestaurantAsset(
  restaurantId: string,
  folder: 'logo' | 'menu' | 'other',
  file: File
): Promise<string> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Only JPEG, PNG, WebP, or GIF images are allowed.');
  }
  if (file.size > MAX_SIZE_BYTES) {
    throw new Error('Image size must be 5 MB or less.');
  }

  const storage = getFirebaseStorage();
  const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const storageRef = ref(
    storage,
    `restaurant-assets/${restaurantId}/${folder}/${safeName}`
  );

  await uploadBytes(storageRef, file, {
    contentType: file.type,
  });

  return getDownloadURL(storageRef);
}
