-- Bring PostgreSQL in sync with prisma/schema.prisma by dropping the stale
-- unique index on (restaurantId, name). The assignment-v1 dataset contains 882
-- valid dish pairs that share a display name within the same restaurant while
-- having distinct IDs/externalSkus (for example D0003 and D0004 in R001).
DROP INDEX IF EXISTS "MenuItem_restaurantId_name_key";
