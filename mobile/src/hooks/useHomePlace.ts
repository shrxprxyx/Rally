import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type HomePlace } from '../lib/homePlace';
import { loadHomePlace, saveHomePlace } from '../lib/homePlaceStore';
import { useAuth } from '../providers/AuthProvider';

// The player's home location. The API keeps it but never returns it, so the phone's own copy is what is shown.
export function useHomePlace() {
  const { profile, updateProfile } = useAuth();
  const profileId = profile?.id;
  const queryClient = useQueryClient();
  const key = ['homePlace', profileId] as const;
  const saved = useQuery({ queryKey: key, queryFn: () => loadHomePlace(profileId!), enabled: Boolean(profileId), staleTime: Infinity });
  // The API first. The phone's copy is written only when the API took it, so the two never disagree about a place that was refused.
  const save = useMutation({
    mutationFn: async (place: HomePlace) => {
      await updateProfile({ homeLocation: { lat: place.lat, lng: place.lng } });
      await saveHomePlace(profileId!, place);
      return place;
    },
    onSuccess: (place) => queryClient.setQueryData(key, place),
  });
  return { place: saved.data ?? null, loading: saved.isPending && Boolean(profileId), save };
}
