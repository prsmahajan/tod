import { normalizeFeedDate } from "@/lib/public-data/feed-date";
import { respondWithPublicData } from "@/lib/public-data/availability";

export interface FeaturedFeedingPhoto {
  id: string;
  imageUrl: string;
  description: string;
  userName: string;
  location?: string;
  feedDate: string;
  animalCount?: number;
  source: "user";
}

export interface FeaturedFeedingDependencies {
  loadDocuments: () => Promise<unknown[] | { documents: unknown[]; nextCursor?: string }>;
  getImageUrl: (imageId: string) => string;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function toFeaturedFeedingPhoto(
  value: unknown,
  getImageUrl: (imageId: string) => string,
): FeaturedFeedingPhoto[] {
  if (!value || typeof value !== "object") return [];

  const document = value as Record<string, unknown>;
  const imageIds = document.imageIds;
  const feedDate = normalizeFeedDate(document.feedDate);

  if (
    !Array.isArray(imageIds)
    || !isNonEmptyString(document.$id)
    || !isNonEmptyString(document.userName)
    || feedDate === null
  ) {
    return [];
  }

  const recordId = document.$id.trim();
  const details: Omit<FeaturedFeedingPhoto, "id" | "imageUrl"> = {
    description: isNonEmptyString(document.description) ? document.description.trim() : "Photo from a verified feeding update.",
    userName: document.userName.trim(),
    feedDate,
    source: "user",
  };

  if (isNonEmptyString(document.location)) {
    details.location = document.location.trim();
  }

  if (
    typeof document.animalCount === "number"
    && Number.isInteger(document.animalCount)
    && document.animalCount > 0
  ) {
    details.animalCount = document.animalCount;
  }

  return imageIds.flatMap((id, index) => isNonEmptyString(id) ? [{
    ...details,
    id: index === 0 ? recordId : `${recordId}:${index}`,
    imageUrl: getImageUrl(id.trim()),
  }] : []);
}

export async function createFeaturedFeedingResponse(
  dependencies: FeaturedFeedingDependencies,
  onError?: (error: unknown) => void,
): Promise<Response> {
  return respondWithPublicData(
    async () => {
      const page = await dependencies.loadDocuments();
      const { documents, nextCursor } = Array.isArray(page) ? { documents: page, nextCursor: undefined } : page;
      const unique = new Map<string, FeaturedFeedingPhoto>();
      for (const document of documents) {
        for (const photo of toFeaturedFeedingPhoto(document, dependencies.getImageUrl)) {
          if (!unique.has(photo.imageUrl)) unique.set(photo.imageUrl, photo);
        }
      }
      return { photos: Array.from(unique.values()), nextCursor };
    },
    "Featured feeding records are unavailable right now.",
    onError,
  );
}
