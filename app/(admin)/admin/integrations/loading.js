import { Skeleton } from "@/components/ui/skeleton";
import Box from "@/components/ui/box";

export default function AdminIntegrationsLoading() {
  return (
    <Box className="space-y-5">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-10 w-80" />
      <Box className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-lg" />
        ))}
      </Box>
    </Box>
  );
}
