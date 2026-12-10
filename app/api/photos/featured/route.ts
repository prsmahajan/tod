import { databases, DATABASE_ID, COLLECTIONS, Query } from '@/lib/neon/server';
import { createFeaturedFeedingResponse } from '@/lib/public-data/featured-feeding';

const pageSize = 12;

export async function GET(request: Request) {
  const cursor = new URL(request.url).searchParams.get('after');
  if (cursor !== null && !/^[a-zA-Z0-9_-]{1,80}$/.test(cursor)) {
    return Response.json({ error: 'Invalid feeding records page' }, { status: 400 });
  }

  return createFeaturedFeedingResponse(
    {
      loadDocuments: async () => {
        const { documents } = await databases.listDocuments(
          DATABASE_ID,
          COLLECTIONS.USER_PHOTOS,
          [
            Query.equal('status', 'approved'),
            Query.orderDesc('$createdAt'),
            Query.limit(pageSize + 1),
            ...(cursor ? [Query.cursorAfter(cursor)] : []),
          ],
        );
        return {
          documents: documents.slice(0, pageSize),
          nextCursor: documents.length > pageSize ? documents[pageSize - 1].$id : undefined,
        };
      },
      getImageUrl: id => '/api/photos/feeding-image/' + encodeURIComponent(id),
    },
    error => console.error('Error fetching feeding photos:', error),
  );
}
